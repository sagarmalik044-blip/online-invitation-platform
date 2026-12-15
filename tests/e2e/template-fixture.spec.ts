import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evidenceDir } from '../harness/paths.ts';
import {
  renderInvitationDocument,
  SECTION_IDS,
} from '../../packages/template-runtime/src/index.ts';
import { loadFixture } from '../../packages/template-runtime/src/testing.ts';

/**
 * P6-03 (TPL-ENGINE-1) accessibility gate on the fixture template render: every fixture
 * guest variant is rendered through the one renderer (`renderInvitationDocument`) and
 * measured with axe (WCAG 2.0/2.1/2.2 A+AA). 0 serious / 0 critical required.
 *
 * The fixture is test-only data under `tests/fixtures/templates/fixture-web2d/` — never a
 * product template (L-39). The page is set directly into the browser (`page.setContent`)
 * so this spec does not depend on any product or harness route.
 */

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('@a11y template fixture guest render has no serious or critical axe violations', async ({
  page,
}) => {
  const { template, content, guests } = loadFixture();

  const pages: Array<{
    guest: string;
    serious: string[];
    critical: string[];
    total: number;
    rulesEvaluated: number;
  }> = [];

  for (const [guestKey, guest] of Object.entries(guests)) {
    await page.setContent(renderInvitationDocument({ template, content, guest }), {
      waitUntil: 'load',
    });
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    pages.push({
      guest: guestKey,
      serious: results.violations
        .filter((violation) => violation.impact === 'serious')
        .map((violation) => violation.id),
      critical: results.violations
        .filter((violation) => violation.impact === 'critical')
        .map((violation) => violation.id),
      total: results.violations.length,
      rulesEvaluated: results.passes.length + results.violations.length,
    });
  }

  const dir = path.join(evidenceDir, 'a11y');
  mkdirSync(dir, { recursive: true });
  const reportPath = path.join(dir, 'axe-template-fixture.json');
  writeFileSync(
    reportPath,
    JSON.stringify(
      {
        generated: new Date().toISOString(),
        fixture: template.manifest.id,
        templateVersion: template.manifest.version,
        pages,
        reportPath,
      },
      null,
      2,
    ),
  );

  console.log(
    `axe template fixture: ${pages
      .map(
        (row) =>
          `${row.guest}: serious=${row.serious.length} critical=${row.critical.length} total=${row.total}`,
      )
      .join('; ')}`,
  );

  for (const row of pages) {
    expect(row.serious, `${row.guest} serious: ${row.serious.join(', ')}`).toHaveLength(0);
    expect(row.critical, `${row.guest} critical: ${row.critical.join(', ')}`).toHaveLength(0);
  }
});

test('@a11y template fixture all-sections page renders every section with keyboard focus order', async ({
  page,
}) => {
  const { template, content, guests } = loadFixture();
  const allGuest = guests['guestAllSections'];
  if (allGuest === undefined) throw new Error('fixture guest guestAllSections is missing');

  await page.setContent(renderInvitationDocument({ template, content, guest: allGuest }), {
    waitUntil: 'load',
  });

  // Every registered non-injected section is in the DOM, and the engine-injected neutral
  // line is not (the guest is ticked to all four functions).
  for (const id of SECTION_IDS) {
    if (id === 'functionsEmpty') {
      await expect(page.locator(`[data-section="${id}"]`)).toHaveCount(0);
    } else {
      await expect(page.locator(`[data-section="${id}"]`).first(), id).toBeVisible();
    }
  }
  await expect(page.locator('[data-tokens-version="1"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.locator('[tabindex]').count()).toBe(0);

  // Keyboard focus order equals DOM order of the focusable links (https-only, rel set).
  const expected = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]')).map((anchor) => ({
      href: anchor.getAttribute('href'),
      text: anchor.textContent?.trim() ?? '',
      rel: anchor.getAttribute('rel'),
    })),
  );
  expect(expected.length).toBeGreaterThan(0);
  for (const entry of expected) {
    expect(entry.href ?? '').toMatch(/^https:\/\//);
    expect(entry.rel).toContain('noopener noreferrer nofollow ugc');
  }

  const focused: Array<{ href: string | null; text: string }> = [];
  for (let step = 0; step < expected.length + 3; step += 1) {
    await page.keyboard.press('Tab');
    const current = await page.evaluate(() => {
      const active = document.activeElement;
      if (active instanceof HTMLAnchorElement) {
        return { href: active.getAttribute('href'), text: active.textContent?.trim() ?? '' };
      }
      return null;
    });
    if (current === null) break;
    focused.push(current);
    if (focused.length === expected.length) break;
  }
  expect(focused.map((entry) => entry.href)).toEqual(expected.map((entry) => entry.href));

  // The zero-tick guest gets the engine-injected neutral line and no ceremony section.
  const zeroGuest = guests['guestZeroTicks'];
  if (zeroGuest === undefined) throw new Error('fixture guest guestZeroTicks is missing');
  await page.setContent(renderInvitationDocument({ template, content, guest: zeroGuest }), {
    waitUntil: 'load',
  });
  await expect(page.locator('[data-section="functionsEmpty"]')).toHaveCount(1);
  await expect(page.locator('[data-ceremony-kind]')).toHaveCount(0);
});
