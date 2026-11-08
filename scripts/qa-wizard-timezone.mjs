import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { chromium } from '@playwright/test';

const base = 'http://localhost:3000';
const db = new PrismaClient();
const browser = await chromium.launch();
let createdId = null;

try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /try the demo studio/i }).click();
  await page.getByRole('button', { name: /enter the studio/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

  await page.goto(`${base}/dashboard/events/new`, { waitUntil: 'domcontentloaded' });
  await page.locator('#event-title').fill('Timezone QA celebration');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.locator('#event-date').fill('2027-03-10');
  await page.locator('#event-time').fill('19:45');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.getByRole('button', { name: /Create the invitation/i }).click();
  await page.waitForURL(/\/studio\/[^?]+/, { timeout: 30_000 });

  const url = new URL(page.url());
  createdId = url.pathname.split('/').filter(Boolean).pop();
  const event = await db.event.findUnique({
    where: { id: createdId },
    select: { startsAt: true, timezone: true }
  });
  if (!event) throw new Error('Created event was not found in the database.');

  const actual = event.startsAt.toISOString();
  const expected = '2027-03-10T14:15:00.000Z';
  console.log(`wizard startsAt: ${actual} (${event.timezone})`);
  console.log(`expected IST conversion: ${expected}`);
  if (actual !== expected) throw new Error(`Timezone conversion mismatch: ${actual}`);
  console.log('wizard timezone: PASS');
} finally {
  if (createdId) {
    await db.event.delete({ where: { id: createdId } }).catch(() => {});
    console.log('temporary event removed');
  }
  await browser.close();
  await db.$disconnect();
}
