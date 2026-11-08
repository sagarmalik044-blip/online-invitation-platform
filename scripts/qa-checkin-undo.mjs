import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { chromium } from '@playwright/test';

const base = 'http://localhost:3000';
const db = new PrismaClient();
const browser = await chromium.launch();
let createdCheckIn = false;

try {
  const invitation = await db.invitation.findUnique({
    where: { shareSlug: 'aarav-weds-meher-demo' },
    select: { eventId: true }
  });
  if (!invitation) throw new Error('Demo wedding invitation not found. Run npm run db:seed.');

  const guest = await db.guest.findFirst({
    where: { eventId: invitation.eventId, name: 'Arjun Bhatia' },
    select: { id: true, name: true, status: true, checkIn: { select: { id: true } } }
  });
  if (!guest) throw new Error('PENDING demo guest Arjun Bhatia not found.');
  if (guest.checkIn) throw new Error('Arjun already has a check-in; pick another PENDING guest.');

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /try the demo studio/i }).click();
  await page.getByRole('button', { name: /enter the studio/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

  const headers = { Origin: base };
  const createResponse = await context.request.post(`${base}/api/checkin`, {
    headers,
    data: { eventId: invitation.eventId, guestId: guest.id }
  });
  if (!createResponse.ok()) throw new Error(`Check-in failed: ${createResponse.status()} ${await createResponse.text()}`);
  createdCheckIn = true;

  const afterCheckIn = await db.guest.findUnique({
    where: { id: guest.id },
    select: { status: true, checkIn: { select: { id: true } } }
  });
  if (!afterCheckIn?.checkIn) throw new Error('Check-in record was not created.');
  if (afterCheckIn.status !== guest.status) {
    throw new Error(`Check-in changed RSVP status: ${guest.status} -> ${afterCheckIn.status}`);
  }

  const undoResponse = await context.request.delete(`${base}/api/checkin`, {
    headers,
    data: { guestId: guest.id }
  });
  if (!undoResponse.ok()) throw new Error(`Undo failed: ${undoResponse.status()} ${await undoResponse.text()}`);
  createdCheckIn = false;

  const afterUndo = await db.guest.findUnique({
    where: { id: guest.id },
    select: { status: true, checkIn: { select: { id: true } } }
  });
  if (afterUndo?.checkIn) throw new Error('Undo left a check-in record behind.');
  if (afterUndo?.status !== guest.status) {
    throw new Error(`Undo changed RSVP status: ${guest.status} -> ${afterUndo?.status}`);
  }

  console.log(`PASS: ${guest.name} status stayed ${guest.status}; check-in created, then undone.`);
  await context.close();
} finally {
  if (createdCheckIn) {
    await db.checkIn.deleteMany({ where: { guest: { name: 'Arjun Bhatia' } } }).catch(() => {});
  }
  await browser.close();
  await db.$disconnect();
}
