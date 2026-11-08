import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const base = 'http://localhost:3000';
const out = 'qa';
const db = new PrismaClient();
const demoInvite = await db.invitation.findUnique({
  where: { shareSlug: 'aarav-weds-meher-demo' },
  select: { eventId: true }
});
if (!demoInvite) throw new Error('Demo wedding not found. Run npm run db:seed first.');
const eventId = demoInvite.eventId;
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const errors = [];

async function newPage(viewport) {
  // Reduced motion makes full-page captures stable: reveal sections are
  // visible immediately instead of fading in while the screenshot is taken.
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${viewport.width}] console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`[${viewport.width}] pageerror: ${err.message}`));
  page.on('response', (res) => {
    if (res.status() >= 500) errors.push(`[${viewport.width}] HTTP ${res.status()}: ${res.url()}`);
  });
  return { context, page };
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function scrollAll(page) {
  await page.evaluate(async () => {
    const step = Math.max(420, Math.floor(window.innerHeight * 0.72));
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 250));
    window.scrollTo(0, 0);
    // Let scroll-triggered reveals finish before the full-page capture.
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
}

async function shot(page, name, { fullPage = true, scroll = true } = {}) {
  if (scroll) await scrollAll(page);
  await settle(page);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage });
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  console.log(`${name}:`, overflow.scrollWidth > overflow.clientWidth + 1 ? `OVERFLOW ${overflow.scrollWidth}/${overflow.clientWidth}` : 'no horizontal overflow');
}

const desktop = await newPage({ width: 1440, height: 1000 });
await desktop.page.goto(base, { waitUntil: 'domcontentloaded' });
await settle(desktop.page);
await shot(desktop.page, 'home-1440');
console.log('Home headings:', await desktop.page.locator('h2').allInnerTexts());

for (const [path, name] of [
  ['/templates', 'templates-1440'],
  ['/pricing', 'pricing-1440'],
  ['/occasions', 'occasions-1440'],
  ['/i/aarav-weds-meher-demo', 'invite-1440'],
  ['/checkin/demo-guest-rohan-2026', 'pass-1440']
]) {
  await desktop.page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  await settle(desktop.page);
  await shot(desktop.page, name);
}

// Login and host studio pages.
await desktop.page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
await settle(desktop.page);
await desktop.page.getByRole('button', { name: /try the demo studio/i }).click();
await desktop.page.getByRole('button', { name: /enter the studio/i }).click();
await desktop.page.waitForURL(/\/dashboard/, { timeout: 30000 });
await settle(desktop.page);
await shot(desktop.page, 'dashboard-1440');

for (const [path, name] of [
  [`/dashboard/events/${eventId}`, 'event-overview-1440'],
  [`/dashboard/events/${eventId}/guests`, 'guests-1440'],
  [`/dashboard/events/${eventId}/checkin`, 'checkin-1440'],
  [`/dashboard/events/${eventId}/wishes`, 'wishes-1440'],
  [`/dashboard/events/${eventId}/settings`, 'event-settings-1440'],
  [`/dashboard/events/${eventId}/billing`, 'event-billing-1440'],
  [`/studio/${eventId}`, 'studio-1440'],
  ['/dashboard/settings', 'account-settings-1440'],
  ['/dashboard/billing', 'account-billing-1440']
]) {
  await desktop.page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  await settle(desktop.page);
  await shot(desktop.page, name);
}

await desktop.page.goto(`${base}/i/maya-turns-seven-demo?preview=1`, { waitUntil: 'domcontentloaded' });
await settle(desktop.page);
const watermark = await desktop.page.getByText(/This free invitation is made with Katha/i).count();
console.log('Free preview watermark count:', watermark);
await shot(desktop.page, 'invite-free-preview-1440');

await desktop.page.goto(`${base}/i/aarav-weds-meher-demo`, { waitUntil: 'domcontentloaded' });
await settle(desktop.page);
const paidWatermark = await desktop.page.getByText(/This free invitation is made with Katha/i).count();
console.log('Paid invite watermark count:', paidWatermark);

// Mobile pass.
const mobile = await newPage({ width: 390, height: 844 });
for (const [path, name] of [
  ['/', 'home-390'],
  ['/templates', 'templates-390'],
  ['/pricing', 'pricing-390'],
  ['/i/aarav-weds-meher-demo', 'invite-390'],
  ['/checkin/demo-guest-rohan-2026', 'pass-390'],
  ['/login', 'login-390']
]) {
  await mobile.page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  await settle(mobile.page);
  await shot(mobile.page, name);
}

// Logged-in mobile dashboard and studio.
await mobile.page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
await settle(mobile.page);
await mobile.page.getByRole('button', { name: /try the demo studio/i }).click();
await mobile.page.getByRole('button', { name: /enter the studio/i }).click();
await mobile.page.waitForURL(/\/dashboard/, { timeout: 30000 });
await settle(mobile.page);
await shot(mobile.page, 'dashboard-390');
await mobile.page.goto(`${base}/dashboard/events/${eventId}`, { waitUntil: 'domcontentloaded' });
await settle(mobile.page);
await shot(mobile.page, 'event-overview-390');
await mobile.page.goto(`${base}/studio/${eventId}`, { waitUntil: 'domcontentloaded' });
await settle(mobile.page);
await shot(mobile.page, 'studio-390');

console.log('Errors:', errors.length ? errors : 'none');

await browser.close();
await db.$disconnect();
