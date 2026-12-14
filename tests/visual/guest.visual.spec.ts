import { expect, test } from '@playwright/test';

// One visual baseline diff (TEST-PLAN G-12 / TEST_STRATEGY §2). The baseline is created
// once with `--update-snapshots` and every later run compares against it pixel for pixel;
// the baseline file lives next to this spec and is committed only when the owner asks.
test('@visual guest invitation page matches the baseline', async ({ page, request }) => {
  const created = await request.post('/v1/events', { data: { title: 'P5-12 Harness Wedding' } });
  expect(created.status()).toBe(201);
  const event = (await created.json()) as { guestPath: string };

  await page.goto(event.guestPath);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await expect(page).toHaveScreenshot('guest-page.png', {
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
    maxDiffPixels: 0,
  });
});
