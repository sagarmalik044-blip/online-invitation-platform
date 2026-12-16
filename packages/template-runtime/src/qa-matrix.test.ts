import { describe, expect, it } from 'vitest';
import {
  ceremonyCombinations,
  detectInAppBrowser,
  parseTemplatePackage,
  QA_DEVICES,
  QA_IN_APP_BROWSER_PROFILES,
  QA_MATRIX_DEFAULTS,
  QA_MATRIX_VERSION,
  QA_NAME_SAMPLES,
  QA_NAME_SHAPES,
  QA_NETWORK_PROFILES,
  runTemplateQa,
  type QaMatrixConfig,
  type TemplatePackage,
  type TemplateQaFindingRow,
  type TemplateQaResult,
} from './index.ts';
import { loadFixture, loadFixturePackageJson } from './testing.ts';

/**
 * QA matrix runner tests (TPL-ENGINE-5; L-6; FR-REN-11; FR-REN-12): the fixture package
 * passes the deterministic engine pass, the matrix covers devices, in-app browser UAs,
 * 7 languages × long/short names, slow network, ticked-only ceremony combinations,
 * reduced motion, budgets and the licence check, and every negative path fails the run
 * with a `template_qa_findings` shaped row.
 */

type Json = Record<string, unknown>;

const AS_OF = '2026-12-16';
const MEASUREMENTS = { guestJsGzipBytes: 20_000 };

function fixtureRun(
  overrides: Partial<Parameters<typeof runTemplateQa>[0]> = {},
): TemplateQaResult {
  const { template, content } = loadFixture();
  return runTemplateQa({
    template,
    content,
    mode: 'local_prototype',
    asOf: AS_OF,
    measurements: MEASUREMENTS,
    ...overrides,
  });
}

function mutateTemplate(mutate: (draft: Json) => void): TemplatePackage {
  const draft = loadFixturePackageJson();
  mutate(draft);
  const parsed = parseTemplatePackage(draft);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

function codesOf(findings: readonly TemplateQaFindingRow[]): string[] {
  return findings.map((finding) => String(finding.context['code']));
}

function blockers(findings: readonly TemplateQaFindingRow[]): TemplateQaFindingRow[] {
  return findings.filter((finding) => finding.severity === 'BLOCKER');
}

describe('QA matrix config data', () => {
  it('covers 2 devices, 4 in-app browsers, 7 languages, 2 name shapes and the slow-3g profile', () => {
    expect(QA_DEVICES.map((device) => device.id)).toEqual(['mobile', 'desktop']);
    expect(QA_DEVICES[0]).toMatchObject({ viewportWidthPx: 390, viewportHeightPx: 844 });
    expect(QA_IN_APP_BROWSER_PROFILES.map((browser) => browser.id)).toEqual([
      'whatsapp',
      'instagram',
      'facebook',
      'telegram',
    ]);
    expect(QA_MATRIX_DEFAULTS.languages).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
    expect(QA_NAME_SHAPES).toEqual(['short', 'long']);
    expect(QA_NETWORK_PROFILES[0]).toMatchObject({
      id: 'slow-3g',
      latencyMs: 400,
      downKbps: 400,
      maxInitialTransferBytes: 614_400,
    });
    expect(QA_MATRIX_DEFAULTS.reducedMotion).toEqual([false, true]);
  });

  it('has a short and a long synthetic name in every launch script, inside the 80-character slot ceiling', () => {
    for (const language of ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']) {
      const sample = QA_NAME_SAMPLES[language];
      expect(sample, language).toBeDefined();
      if (sample === undefined) continue;
      expect(sample.short.length, language).toBeGreaterThanOrEqual(1);
      expect(sample.long.length, language).toBeGreaterThan(20);
      expect(sample.long.length, language).toBeLessThanOrEqual(80);
      expect(sample.long.length, language).toBeGreaterThan(sample.short.length);
    }
  });

  it('detects each in-app browser user agent and not a plain Chrome one', () => {
    for (const profile of QA_IN_APP_BROWSER_PROFILES) {
      expect(detectInAppBrowser(profile.userAgent)?.id, profile.id).toBe(profile.id);
    }
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      ),
    ).toBeNull();
  });

  it('generates none + each single + pairwise + all ceremony combinations deterministically', () => {
    const functions = [{ id: 'haldi' }, { id: 'sangeet' }, { id: 'wedding' }, { id: 'reception' }];
    const combos = ceremonyCombinations(functions);
    expect(combos.map((combo) => combo.id)).toEqual([
      'none',
      'single:haldi',
      'single:sangeet',
      'single:wedding',
      'single:reception',
      'pair:haldi+sangeet',
      'pair:haldi+wedding',
      'pair:haldi+reception',
      'pair:sangeet+wedding',
      'pair:sangeet+reception',
      'pair:wedding+reception',
      'all',
    ]);
    expect(combos[0]?.ticks).toEqual([]);
    expect(combos.at(-1)?.ticks).toEqual(['haldi', 'sangeet', 'wedding', 'reception']);
    expect(ceremonyCombinations(functions, ['all']).map((combo) => combo.id)).toEqual(['all']);
  });
});

describe('QA matrix runner — the fixture package passes the engine pass', () => {
  it('returns a template_qa_runs / template_qa_findings shaped PASSED result', () => {
    const before = Date.now();
    const result = fixtureRun({ startedAt: '2026-12-16T10:00:00Z', triggeredBy: null });
    expect(result.run.status).toBe('PASSED');
    expect(result.run.templateId).toBe('fixture-web2d');
    expect(result.run.templateVersion).toBe('1.0.0');
    expect(result.run.startedAt).toBe('2026-12-16T10:00:00Z');
    expect(result.run.finishedAt).toBeNull();
    expect(result.findings).toEqual([]);
    // Shape is the DB contract: only the documented columns (ids/timestamps assigned at insert).
    expect(Object.keys(result.run).sort()).toEqual([
      'finishedAt',
      'matrix',
      'startedAt',
      'status',
      'templateId',
      'templateVersion',
      'triggeredBy',
    ]);
    expect(Date.now() - before).toBeLessThan(10_000);
  });

  it('records the matrix dimensions and every cell as data (scope honest about what is not measured)', () => {
    const { run } = fixtureRun();
    const matrix = run.matrix;
    expect(matrix.matrixVersion).toBe(QA_MATRIX_VERSION);
    expect(matrix.scope).toBe('engine-in-memory');
    expect(matrix.mode).toBe('local_prototype');
    expect(matrix.asOf).toBe(AS_OF);
    expect(matrix.devices).toHaveLength(2);
    expect(matrix.inAppBrowsers).toHaveLength(4);
    expect(matrix.languages).toHaveLength(7);
    expect(matrix.nameShapes).toHaveLength(2);
    expect(matrix.ceremonyCombinations).toHaveLength(12);
    expect(matrix.reducedMotion).toEqual([false, true]);
    expect(matrix.checksRun).toEqual([
      'render',
      'perf_budget',
      'licence',
      'language',
      'combination',
      'webview',
    ]);
    expect(matrix.notMeasuredInEngine.join(' ')).toContain('layout_overflow');
    expect(matrix.notMeasuredInEngine.join(' ')).toContain('contrast');
    expect(matrix.budgets.guestJsGzipBytesMeasured).toBe(20_000);
    expect(matrix.budgets.guestJsGzipKbCeiling).toBe(150);
    expect(matrix.budgets.lcpMsCeiling).toBe(2500);
    expect(matrix.budgets.slowNetworkMaxInitialTransferBytes).toBe(614_400);

    // 4 device×motion baselines + 13 new language×name cells + 11 new combination cells
    // + 4 in-app-browser cells = 32 unique cells; all pass for the fixture package.
    expect(matrix.cells).toHaveLength(32);
    expect(matrix.cells.every((cell) => cell.ok)).toBe(true);
    const cellIds = matrix.cells.map((cell) => cell.id);
    expect(new Set(cellIds).size).toBe(cellIds.length);
    // each cell carries the dimensions visibly
    expect(cellIds).toContain('mobile|en|short|haldi+sangeet+wedding+reception|motion:off|ua:none');
    expect(cellIds).toContain('desktop|en|short|haldi+sangeet+wedding+reception|motion:on|ua:none');
    expect(cellIds).toContain('mobile|hi|long|haldi+sangeet+wedding+reception|motion:off|ua:none');
    expect(cellIds).toContain('mobile|te|short|haldi+sangeet+wedding+reception|motion:off|ua:none');
    expect(cellIds).toContain('mobile|en|short|none|motion:off|ua:none');
    expect(cellIds).toContain('mobile|en|short|wedding|motion:off|ua:none');
    expect(cellIds).toContain('mobile|en|short|haldi+reception|motion:off|ua:none');
    expect(cellIds).toContain(
      'mobile|en|short|haldi+sangeet+wedding+reception|motion:off|ua:whatsapp',
    );
    const webviewCell = matrix.cells.find((cell) => cell.inAppBrowser === 'whatsapp');
    expect(webviewCell?.checks).toContain('webview');
    expect(webviewCell?.checks).toContain('combination');
  });

  it('is deterministic: the same input produces an identical result', () => {
    expect(fixtureRun()).toEqual(fixtureRun());
  });

  it('takes the matrix as config data (a smaller matrix runs fewer cells)', () => {
    const custom: QaMatrixConfig = {
      ...QA_MATRIX_DEFAULTS,
      devices: [QA_DEVICES[0]!],
      inAppBrowsers: [],
      languages: ['en'],
      nameShapes: ['short'],
      combinationModes: ['all'],
      reducedMotion: [false],
    };
    const result = fixtureRun({ matrix: custom });
    expect(result.run.status).toBe('PASSED');
    expect(result.run.matrix.cells).toHaveLength(1);
    expect(result.run.matrix.inAppBrowsers).toEqual([]);
    expect(result.run.matrix.devices).toHaveLength(1);
  });
});

describe('QA matrix runner — negative rows fail the run with findings', () => {
  it('fails the licence row when a third-party asset is present in public_launch, passes in local_prototype with an INFO note', () => {
    const template = mutateTemplate((draft) => {
      const manifest = draft['manifest'] as Json;
      const asset = (manifest['assets'] as Json[])[0]!;
      asset['licence'] = {
        state: 'third_party_authorised',
        source: 'third-party reference artwork (fixture test, no file)',
        allowedUse: 'third-party · owner-authorised (OD-35) · not licence-clean — local only',
      };
    });
    const { content } = loadFixture();

    const local = runTemplateQa({
      template,
      content,
      mode: 'local_prototype',
      asOf: AS_OF,
      measurements: MEASUREMENTS,
    });
    expect(local.run.status).toBe('PASSED');
    expect(local.findings).toHaveLength(1);
    expect(local.findings[0]).toMatchObject({ checkType: 'licence', severity: 'INFO' });
    expect(local.findings[0]?.context).toMatchObject({
      code: 'LICENCE_THIRD_PARTY_LOCAL_ONLY',
      assetId: 'fixture-gallery-1',
    });

    const publicRun = runTemplateQa({
      template,
      content,
      mode: 'public_launch',
      asOf: AS_OF,
      measurements: MEASUREMENTS,
    });
    expect(publicRun.run.status).toBe('FAILED');
    const licenceBlocker = blockers(publicRun.findings).find(
      (finding) => finding.checkType === 'licence',
    );
    expect(licenceBlocker).toMatchObject({
      checkType: 'licence',
      severity: 'BLOCKER',
      artifacts: null,
    });
    expect(licenceBlocker?.context).toMatchObject({
      code: 'LICENCE_STATE_NOT_ALLOWED',
      assetId: 'fixture-gallery-1',
      state: 'third_party_authorised',
      mode: 'public_launch',
    });
    expect(licenceBlocker?.message).toContain('fixture-gallery-1');
    for (const finding of publicRun.findings) {
      expect(Object.keys(finding).sort()).toEqual([
        'artifacts',
        'checkType',
        'context',
        'message',
        'severity',
      ]);
    }
  });

  it('fails the perf_budget row when the measured guest JS gzip exceeds the template budget', () => {
    const result = fixtureRun({ measurements: { guestJsGzipBytes: 160 * 1024 } });
    expect(result.run.status).toBe('FAILED');
    const finding = blockers(result.findings).find(
      (candidate) => candidate.context['code'] === 'GUEST_JS_BUDGET_EXCEEDED',
    );
    expect(finding?.checkType).toBe('perf_budget');
    expect(finding?.context).toMatchObject({
      measuredBytes: 160 * 1024,
      budgetKb: 150,
    });
  });

  it('fails the LCP budget row when a measured LCP exceeds the template budget', () => {
    const result = fixtureRun({ measurements: { guestJsGzipBytes: 20_000, lcpMs: 3000 } });
    expect(result.run.status).toBe('FAILED');
    expect(codesOf(result.findings)).toContain('LCP_BUDGET_EXCEEDED');
    expect(result.run.matrix.budgets.lcpMsMeasured).toBe(3000);
  });

  it('fails the slow-network budget when ticked assets plus JS exceed the initial transfer budget', () => {
    const template = mutateTemplate((draft) => {
      const manifest = draft['manifest'] as Json;
      (manifest['assets'] as Json[]).push({
        id: 'heavy-image',
        kind: 'image',
        contentHash: 'd'.repeat(64),
        mime: 'image/webp',
        bytes: 700_000,
        licence: { state: 'own', source: 'fixture test', allowedUse: 'synthetic test asset' },
      });
    });
    const { content } = loadFixture();
    const result = runTemplateQa({
      template,
      content,
      mode: 'local_prototype',
      asOf: AS_OF,
      measurements: { guestJsGzipBytes: 20_000 },
    });
    expect(result.run.status).toBe('FAILED');
    const finding = blockers(result.findings).find(
      (candidate) => candidate.context['code'] === 'SLOW_NETWORK_TRANSFER_BUDGET_EXCEEDED',
    );
    expect(finding?.checkType).toBe('perf_budget');
    expect(finding?.context).toMatchObject({
      network: 'slow-3g',
      initialTransferBytes: 731_008,
      budgetBytes: 614_400,
    });
    expect(codesOf(result.findings)).not.toContain('ASSET_BUDGET_EXCEEDED');
  });

  it('fails the language row when the template does not declare all seven launch languages', () => {
    const template = mutateTemplate((draft) => {
      const manifest = draft['manifest'] as Json;
      manifest['languages'] = ['en'];
      manifest['defaultLocale'] = 'en';
      const strings = draft['strings'] as Record<string, unknown>;
      draft['strings'] = { en: strings['en'] };
    });
    const { content } = loadFixture();
    const result = runTemplateQa({
      template,
      content,
      mode: 'local_prototype',
      asOf: AS_OF,
      measurements: MEASUREMENTS,
    });
    expect(result.run.status).toBe('FAILED');
    const missing = result.findings.filter(
      (finding) => finding.context['code'] === 'TEMPLATE_LANGUAGE_MISSING',
    );
    expect(missing).toHaveLength(6);
    expect(missing.every((finding) => finding.checkType === 'language')).toBe(true);
    expect(missing.map((finding) => finding.context['locale']).sort()).toEqual([
      'bn',
      'gu',
      'hi',
      'mr',
      'ta',
      'te',
    ]);
    // The cells that did run (declared language only) still rendered fine.
    expect(result.run.matrix.cells.every((cell) => cell.ok)).toBe(true);
  });

  it('fails the webview row when an in-app-browser user agent does not carry its token', () => {
    const matrix: QaMatrixConfig = {
      ...QA_MATRIX_DEFAULTS,
      inAppBrowsers: [
        {
          id: 'whatsapp',
          label: 'broken whatsapp fixture (negative test)',
          token: 'WhatsApp/',
          userAgent: 'Mozilla/5.0 (Linux; Android 14) plain Chrome/124.0 Mobile Safari/537.36',
        },
      ],
    };
    const result = fixtureRun({ matrix });
    expect(result.run.status).toBe('FAILED');
    const finding = blockers(result.findings).find(
      (candidate) => candidate.checkType === 'webview',
    );
    expect(finding?.context).toMatchObject({
      code: 'UA_TOKEN_NOT_DETECTED',
      profileId: 'whatsapp',
    });
    const browserCell = result.run.matrix.cells.find((cell) => cell.inAppBrowser === 'whatsapp');
    expect(browserCell?.ok).toBe(false);
  });

  it('fails the render row honestly for a kind that has no renderer (pdf)', () => {
    const template = mutateTemplate((draft) => {
      (draft['manifest'] as Json)['kind'] = 'pdf';
    });
    const { content } = loadFixture();
    const result = runTemplateQa({
      template,
      content,
      mode: 'local_prototype',
      asOf: AS_OF,
      measurements: MEASUREMENTS,
    });
    expect(result.run.status).toBe('FAILED');
    expect(result.run.matrix.cells).toEqual([]);
    const finding = blockers(result.findings).find(
      (candidate) => candidate.context['code'] === 'KIND_NOT_IMPLEMENTED',
    );
    expect(finding?.checkType).toBe('render');
    expect(finding?.context).toMatchObject({ kind: 'pdf' });
  });

  it('keeps timestamps/triggeredBy null unless supplied (no clock inside the runner)', () => {
    const { run } = fixtureRun();
    expect(run.startedAt).toBeNull();
    expect(run.finishedAt).toBeNull();
    expect(run.triggeredBy).toBeNull();
  });
});
