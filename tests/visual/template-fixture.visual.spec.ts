import { expect, test } from '@playwright/test';
import { renderInvitationDocument } from '../../packages/template-runtime/src/index.ts';
import { loadFixture } from '../../packages/template-runtime/src/testing.ts';

/**
 * P6-03 visual snapshot for the fixture template render (test-only fixture — never a
 * product template, L-39). One baseline, pixel-exact diff (`maxDiffPixels: 0`), created
 * once with `--update-snapshots` and compared on every later run.
 */
test('@visual template fixture guest page matches the baseline', async ({ page }) => {
  const { template, content, guests } = loadFixture();
  const guest = guests['guestTickedSangeetWedding'];
  if (guest === undefined) throw new Error('fixture guest guestTickedSangeetWedding is missing');

  await page.setContent(renderInvitationDocument({ template, content, guest }), {
    waitUntil: 'load',
  });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await expect(page).toHaveScreenshot('template-fixture-guest.png', {
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
    maxDiffPixels: 0,
  });
});

test('@visual template fixture all-sections story page matches the baseline', async ({ page }) => {
  const { template, content, guests } = loadFixture();
  const guest = guests['guestAllSections'];
  if (guest === undefined) throw new Error('fixture guest guestAllSections is missing');

  await page.setContent(renderInvitationDocument({ template, content, guest }), {
    waitUntil: 'load',
  });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await expect(page).toHaveScreenshot('template-fixture-all-sections.png', {
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
    maxDiffPixels: 0,
  });
});
