import { expect, test, type Page } from '@playwright/test';
import { renderInvitationDocument } from '../../packages/template-runtime/src/index.ts';
import { loadFixture } from '../../packages/template-runtime/src/testing.ts';

/**
 * Reduced-motion test (TPL-ENGINE-4; ADR-015 §6; OD-10a): with the OS/browser
 * `prefers-reduced-motion: reduce` setting the rendered invitation collapses every motion
 * token to the template's reduced value (0ms) and disables animation/transition on the
 * page and its descendants; the `static` tier does the same without the media query.
 *
 * A probe element with a real CSS animation/transition is injected inside `.ih-inv` so the
 * `animation:none!important;transition:none!important` rules are proven by computed style
 * (not by the default `none` value of an element that never animated).
 */

const PROBE_CSS =
  '@keyframes ih-probe{from{opacity:0}to{opacity:1}}' +
  '.ih-inv .ih-probe{animation:ih-probe 1s linear infinite;transition:opacity 1s}';

async function measure(page: Page): Promise<{
  reveal: string;
  cover: string;
  durationFast: string;
  animationName: string;
  transitionDuration: string;
  sectionAnimation: string;
  sectionTransitionDuration: string;
}> {
  return page.evaluate((probeCss) => {
    const root = document.querySelector('.ih-inv');
    const section = document.querySelector('.ih-inv section');
    if (root === null || section === null) throw new Error('missing .ih-inv / section');
    const styleTag = document.createElement('style');
    styleTag.textContent = probeCss;
    document.head.appendChild(styleTag);
    const probe = document.createElement('div');
    probe.className = 'ih-probe';
    root.appendChild(probe);
    const style = getComputedStyle(root);
    const sectionStyle = getComputedStyle(section);
    const probeStyle = getComputedStyle(probe);
    return {
      reveal: style.getPropertyValue('--ih-motion-reveal-ms').trim(),
      cover: style.getPropertyValue('--ih-motion-cover-ms').trim(),
      durationFast: style.getPropertyValue('--ih-motion-duration-fast').trim(),
      animationName: probeStyle.animationName,
      transitionDuration: probeStyle.transitionDuration,
      sectionAnimation: sectionStyle.animationName,
      sectionTransitionDuration: sectionStyle.transitionDuration,
    };
  }, PROBE_CSS);
}

test('prefers-reduced-motion collapses motion tokens and disables animation/transition', async ({
  page,
}) => {
  const { template, content, guests } = loadFixture();
  const guest = guests['guestAllSections']!;
  const html = renderInvitationDocument({ template, content, guest });
  expect(html).toContain('@media (prefers-reduced-motion: reduce)');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setContent(html, { waitUntil: 'load' });
  const normal = await measure(page);
  expect(normal).toEqual({
    reveal: '450ms',
    cover: '900ms',
    durationFast: '150ms',
    animationName: 'ih-probe',
    transitionDuration: '1s',
    sectionAnimation: 'none',
    sectionTransitionDuration: '0s',
  });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setContent(html, { waitUntil: 'load' });
  const reduced = await measure(page);
  expect(reduced).toEqual({
    reveal: '0ms',
    cover: '0ms',
    durationFast: '0ms',
    animationName: 'none',
    transitionDuration: '0s',
    sectionAnimation: 'none',
    sectionTransitionDuration: '0s',
  });

  // The static tier gets the same collapse without the media query.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const staticHtml = renderInvitationDocument({ template, content, guest, tier: 'static' });
  await page.setContent(staticHtml, { waitUntil: 'load' });
  const staticTier = await measure(page);
  expect(staticTier).toEqual({
    reveal: '0ms',
    cover: '0ms',
    durationFast: '0ms',
    animationName: 'none',
    transitionDuration: '0s',
    sectionAnimation: 'none',
    sectionTransitionDuration: '0s',
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});
