// A host buys a template through the prototype's flow (UJ-01: sign in, checkout with the test payment), the way a
// check reaches a studio that may publish (FR-MKT-07: publishing waits for the purchase). Test values only.
export async function buyTemplate(page, base, slug = 'wedding-rajmahal') {
  await page.goto(`${base}/studio/?buy=${slug}`, { waitUntil: 'networkidle' });
  if (await page.$('input[name="email"]')) {
    await page.fill('input[name="name"]', 'Test Host');
    await page.fill('input[name="email"]', 'host@example.test');
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  const pay = page.getByRole('button', { name: 'Pay (test)' });
  if (await pay.count()) await pay.click();
  await page.locator('h1').filter({ hasText: /The template is yours|You already own this template/ }).waitFor({ timeout: 10000 });
  await page.goto(`${base}/studio/`, { waitUntil: 'networkidle' });
}
