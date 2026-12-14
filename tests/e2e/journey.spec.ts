import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evidenceDir } from '../harness/paths.ts';

interface CreatedEvent {
  id: string;
  title: string;
  guestPath: string;
}

interface RsvpBody {
  id: string;
  title: string;
  rsvps: Array<{ name: string; at: string }>;
}

async function createEvent(request: APIRequestContext, title: string): Promise<CreatedEvent> {
  const created = await request.post('/v1/events', { data: { title } });
  expect(created.status()).toBe(201);
  return (await created.json()) as CreatedEvent;
}

function axeCounts(violations: ReadonlyArray<{ impact?: string | null; id: string }>): {
  serious: string[];
  critical: string[];
  total: number;
} {
  return {
    serious: violations.filter((violation) => violation.impact === 'serious').map((v) => v.id),
    critical: violations.filter((violation) => violation.impact === 'critical').map((v) => v.id),
    total: violations.length,
  };
}

test('journey smoke: create event → guest open → RSVP', async ({ page, request }) => {
  // 1. Create event through the (skeleton + harness) API.
  const event = await createEvent(request, 'P5-12 Harness Wedding');

  // 2. Guest opens the invitation page.
  const opened = await page.goto(event.guestPath);
  expect(opened?.status()).toBe(200);
  await expect(page).toHaveTitle(/P5-12 Harness Wedding/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('P5-12 Harness Wedding');

  // 3. RSVP through the page's form.
  await page.getByLabel('Your name').fill('Synthetic Guest');
  await page.getByRole('button', { name: 'RSVP' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you, Synthetic Guest' })).toBeVisible();

  // 4. The API must show exactly the effect the page claimed.
  const after = await request.get(`/v1/events/${event.id}/rsvps`);
  expect(after.status()).toBe(200);
  const body = (await after.json()) as RsvpBody;
  expect(body.rsvps).toHaveLength(1);
  expect(body.rsvps[0]?.name).toBe('Synthetic Guest');
});

test('@a11y guest pages have no serious or critical axe violations', async ({ page, request }) => {
  const event = await createEvent(request, 'P5-12 Harness Wedding');

  await page.goto(event.guestPath);
  const guestOpenUrl = page.url();
  const guestOpen = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();

  await page.getByLabel('Your name').fill('Synthetic Guest');
  await page.getByRole('button', { name: 'RSVP' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you, Synthetic Guest' })).toBeVisible();
  const thankYou = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();

  const guestOpenCounts = axeCounts(guestOpen.violations);
  const thankYouCounts = axeCounts(thankYou.violations);

  const dir = path.join(evidenceDir, 'a11y');
  mkdirSync(dir, { recursive: true });
  const reportPath = path.join(dir, 'axe-guest.json');
  writeFileSync(
    reportPath,
    JSON.stringify(
      {
        generated: new Date().toISOString(),
        pages: [
          { url: guestOpenUrl, ...guestOpenCounts },
          { url: page.url(), ...thankYouCounts },
        ],
        rulesEvaluated: {
          guestOpen: guestOpen.passes.length + guestOpen.violations.length,
          thankYou: thankYou.passes.length + thankYou.violations.length,
        },
        violations: [...guestOpen.violations, ...thankYou.violations].map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.length,
        })),
        reportPath,
      },
      null,
      2,
    ),
  );

  // Printed so the run log carries the counts the card must paste.
  console.log(
    `axe guest-open: serious=${guestOpenCounts.serious.length} critical=${guestOpenCounts.critical.length} ` +
      `total=${guestOpenCounts.total}; thank-you: serious=${thankYouCounts.serious.length} ` +
      `critical=${thankYouCounts.critical.length} total=${thankYouCounts.total}`,
  );

  expect(guestOpenCounts.serious, `serious: ${guestOpenCounts.serious.join(', ')}`).toHaveLength(0);
  expect(guestOpenCounts.critical, `critical: ${guestOpenCounts.critical.join(', ')}`).toHaveLength(
    0,
  );
  expect(thankYouCounts.serious, `serious: ${thankYouCounts.serious.join(', ')}`).toHaveLength(0);
  expect(thankYouCounts.critical, `critical: ${thankYouCounts.critical.join(', ')}`).toHaveLength(
    0,
  );
});
