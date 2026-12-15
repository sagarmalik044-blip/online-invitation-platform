import { expect, test } from '@playwright/test';
import {
  LAUNCH_LANGUAGES,
  LAUNCH_LANGUAGE_SCRIPTS,
  renderInvitationDocument,
  validateHostContent,
  type GuestContext,
  type LaunchLanguage,
} from '../../packages/template-runtime/src/index.ts';
import { loadFixture } from '../../packages/template-runtime/src/testing.ts';

/**
 * 7 languages × script fonts at the template viewport (TPL-ENGINE-4; OD-10; FR-REN-03;
 * FR-REN-06; FR-REN-11 "all 7 languages, long, short and missing names"):
 *
 * Renders the fixture invitation at the 390×844 phone viewport for every OD-10 launch
 * language with short, initial-only, hyphenated, long and long-script names (plus a
 * worst-case host content with long couple names and event title), and measures in a real
 * browser: the effective per-script font tokens are applied, `lang`/`dir` are right, and
 * no element overflows the viewport or clips its text.
 */

type Fixture = ReturnType<typeof loadFixture>;

const LANGUAGE_NAMES: Readonly<Record<LaunchLanguage, string>> = {
  en: 'Asha',
  hi: 'आशा',
  mr: 'आशा',
  gu: 'આશા',
  bn: 'আশা',
  ta: 'ஆஷா',
  te: 'ఆశా',
};

const FONT_FAMILIES: Readonly<Record<string, { body: string; display: string }>> = {
  latin: { body: 'Verdana', display: 'Georgia' },
  devanagari: { body: 'Noto Sans Devanagari', display: 'Noto Serif Devanagari' },
  gujarati: { body: 'Noto Sans Gujarati', display: 'Noto Serif Gujarati' },
  bengali: { body: 'Noto Sans Bengali', display: 'Noto Serif Bengali' },
  tamil: { body: 'Noto Sans Tamil', display: 'Noto Serif Tamil' },
  telugu: { body: 'Noto Sans Telugu', display: 'Noto Serif Telugu' },
};

function longScriptName(language: LaunchLanguage): string {
  const part = LANGUAGE_NAMES[language];
  let value = part;
  while (`${value}-${part}`.length <= 70) value = `${value}-${part}`;
  return value;
}

function worstCaseFixture(): Fixture {
  const fixture = loadFixture();
  const draft = JSON.parse(JSON.stringify(fixture.content)) as Record<string, unknown>;
  draft['couple'] = {
    bride: { name: 'Lakshmi-Narasimha-Venkata-Subramanian-Rajagopalan Iyer' },
    groom: { name: 'Aarav-Siddhartha-Ramachandra-Venkatesh Iyer' },
  };
  draft['event'] = {
    ...(draft['event'] as Record<string, unknown>),
    title: 'Wedding of Lakshmi-Narasimha and Aarav-Siddhartha at Fixture Garden Hall (test)',
  };
  draft['sections'] = { hidden: [] };
  const validated = validateHostContent(fixture.template, draft);
  if (!validated.ok)
    throw new Error(`worst-case content invalid: ${JSON.stringify(validated.issues)}`);
  return { ...fixture, content: validated.value };
}

interface LayoutMetrics {
  innerWidth: number;
  scrollWidth: number;
  overflowing: string[];
  clipped: string[];
  lang: string;
  dir: string;
  mainLang: string | null;
  mainDir: string | null;
  bodyFont: string;
  headingFont: string;
  text: string;
}

test('all 7 launch languages render with their script fonts, correct lang/dir and no overflow at 390×844', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = worstCaseFixture();

  const failures: string[] = [];
  let rendered = 0;

  for (const language of LAUNCH_LANGUAGES) {
    const script = LAUNCH_LANGUAGE_SCRIPTS[language];
    const fonts = FONT_FAMILIES[script]!;
    const ticked = ['haldi', 'sangeet', 'wedding', 'reception'];
    const cases: Array<{ label: string; guest: GuestContext; expectedName: string }> = [
      {
        label: 'short',
        guest: { firstName: 'A', salutation: 'Shri', locale: language, functionTicks: ticked },
        expectedName: 'A',
      },
      {
        label: 'initials',
        guest: {
          firstName: 'K. R. Iyer',
          salutation: 'Shri',
          locale: language,
          functionTicks: ticked,
        },
        expectedName: 'K. R. Iyer',
      },
      {
        label: 'hyphenated',
        guest: {
          firstName: 'Lakshmi-Narasimha',
          salutation: 'Shri',
          locale: language,
          functionTicks: ticked,
        },
        expectedName: 'Lakshmi-Narasimha',
      },
      {
        label: 'long',
        guest: {
          firstName: 'Lakshmi-Narasimha Venkata Subramanian-Rajagopalan Iyer',
          salutation: 'Shri',
          locale: language,
          functionTicks: ticked,
        },
        expectedName: 'Lakshmi-Narasimha Venkata Subramanian-Rajagopalan Iyer',
      },
      {
        label: 'long-script',
        guest: {
          firstName: 'Asha',
          salutation: 'Shri',
          locale: language,
          functionTicks: ticked,
          nameTranslations: [{ language, text: longScriptName(language), source: 'host' }],
        },
        expectedName: longScriptName(language),
      },
    ];

    for (const testCase of cases) {
      const html = renderInvitationDocument({
        template: fixture.template,
        content: fixture.content,
        guest: testCase.guest,
      });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);

      const metrics = (await page.evaluate(() => {
        const viewport = window.innerWidth;
        const root = document.documentElement;
        const main = document.querySelector('main.ih-inv');
        if (main === null) {
          return {
            innerWidth: viewport,
            scrollWidth: root.scrollWidth,
            overflowing: ['no main.ih-inv element'],
            clipped: [],
            lang: root.lang,
            dir: root.dir,
            mainLang: null,
            mainDir: null,
            bodyFont: '',
            headingFont: '',
            text: '',
          } satisfies LayoutMetrics;
        }
        const overflowing: string[] = [];
        for (const element of Array.from(document.querySelectorAll('body *'))) {
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          if (rect.right > viewport + 0.5 || rect.left < -0.5) {
            overflowing.push(
              `${element.tagName.toLowerCase()}.${element.className || '-'} [${Math.round(rect.left)}..${Math.round(rect.right)}]`,
            );
          }
        }
        const clipped: string[] = [];
        for (const element of Array.from(document.querySelectorAll('.ih-inv *'))) {
          if (element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1) {
            clipped.push(
              `${element.tagName.toLowerCase()}.${element.className || '-'} scroll=${element.scrollWidth} client=${element.clientWidth}`,
            );
          }
        }
        const heading = main.querySelector('h1');
        return {
          innerWidth: viewport,
          scrollWidth: root.scrollWidth,
          overflowing: overflowing.slice(0, 5),
          clipped: clipped.slice(0, 5),
          lang: root.lang,
          dir: root.dir,
          mainLang: main.getAttribute('lang'),
          mainDir: main.getAttribute('dir'),
          bodyFont: getComputedStyle(main).fontFamily,
          headingFont: heading === null ? '' : getComputedStyle(heading).fontFamily,
          text: main.textContent ?? '',
        } satisfies LayoutMetrics;
      })) as LayoutMetrics;

      const tag = `${language}/${testCase.label}`;
      if (metrics.lang !== language) failures.push(`${tag}: html lang=${metrics.lang}`);
      if (metrics.dir !== 'ltr') failures.push(`${tag}: html dir=${metrics.dir}`);
      if (metrics.mainLang !== language) failures.push(`${tag}: main lang=${metrics.mainLang}`);
      if (metrics.mainDir !== 'ltr') failures.push(`${tag}: main dir=${metrics.mainDir}`);
      if (metrics.scrollWidth > metrics.innerWidth + 1) {
        failures.push(`${tag}: horizontal overflow ${metrics.scrollWidth} > ${metrics.innerWidth}`);
      }
      if (metrics.overflowing.length > 0)
        failures.push(`${tag}: overflowing ${metrics.overflowing.join(', ')}`);
      if (metrics.clipped.length > 0)
        failures.push(`${tag}: clipped ${metrics.clipped.join(', ')}`);
      if (!metrics.bodyFont.includes(fonts.body)) {
        failures.push(`${tag}: body font '${metrics.bodyFont}' lacks '${fonts.body}'`);
      }
      if (!metrics.headingFont.includes(fonts.display)) {
        failures.push(`${tag}: heading font '${metrics.headingFont}' lacks '${fonts.display}'`);
      }
      if (!metrics.text.includes(testCase.expectedName)) {
        failures.push(`${tag}: guest name '${testCase.expectedName}' not rendered`);
      }
      rendered += 1;
    }
  }

  expect(failures, failures.join('\n')).toEqual([]);
  expect(rendered).toBe(LAUNCH_LANGUAGES.length * 5);
});

test('overflow detector sensitivity control: an unwrapped long token overflows 390px and wrapping fixes it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const token = 'W'.repeat(80);

  await page.setContent(
    `<style>body{margin:0}.box{width:390px;font-size:32px}</style><div class="box"><span style="white-space:nowrap">${token}</span></div>`,
    { waitUntil: 'load' },
  );
  const withoutWrap = await page.evaluate(() => ({
    inner: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(withoutWrap.scroll).toBeGreaterThan(withoutWrap.inner + 1);

  await page.setContent(
    `<style>body{margin:0}.box{width:390px;font-size:32px;overflow-wrap:anywhere}</style><div class="box">${token}</div>`,
    { waitUntil: 'load' },
  );
  const withWrap = await page.evaluate(() => ({
    inner: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(withWrap.scroll).toBeLessThanOrEqual(withWrap.inner + 1);
});
