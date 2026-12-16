import { DEFAULT_ASSET_INTAKE_LIMITS } from './asset-intake.ts';
import type { TemplateKind, TemplatePackage } from './contract.ts';
import type { HostContent } from './content.ts';
import { composeGuestView, type GuestContext } from './guest.ts';
import { KIND_ADAPTERS, selectRenderTier } from './kinds.ts';
import { evaluateLicenceGate, type LicenceGateMode } from './licence-gate.ts';
import { LAUNCH_LANGUAGES, scriptForLocale } from './scripts.ts';
import { renderInvitationDocument } from './server.ts';

/**
 * QA matrix runner (TPL-ENGINE-5; L-6; FR-REN-11; FR-REN-12; ADR-003 Amendment 1; CI_CD §10).
 *
 * The matrix is data (R-1) — device profiles, in-app-browser user agents, the seven OD-10
 * languages with long/short names, the slow-network profile, the ceremony combinations and
 * the reduced-motion flags are exported config objects, overridable per run. The runner
 * produces a deterministic, in-memory result shaped like `template_qa_runs` (status, matrix
 * jsonb) and `template_qa_findings` (check_type, context, severity, message, artifacts); DB
 * wiring lands with P6-28.
 *
 * What this engine pass actually checks today (every cell is in `matrix.cells`):
 *   - `render`       the document composes and renders for every cell (viewport meta,
 *                    `data-tier`, reduced-motion CSS + static tier for reduced-motion cells);
 *   - `language`     every launch language resolves its own strings bundle, `lang`,
 *                    `data-script` and the guest's long/short name (no truncation);
 *   - `combination`  ticked-only: only ticked functions/ceremony sections/ceremony assets
 *                    are in the payload and HTML; zero ticks shows `functionsEmpty`;
 *   - `webview`      the in-app-browser UA is detected and the ADR-015 tier rule keeps it on
 *                    `2d` even with WebGL available;
 *   - `perf_budget`  declared budgets vs the decided ceilings, measured guest JS gzip budget,
 *                    per-asset byte budgets and the slow-network transfer/load budget;
 *   - `licence`      the OD-35/OD-29 licence gate for the run's mode and `asOf` date.
 *
 * NOT measured in this engine pass (honest scope — `matrix.notMeasuredInEngine`): real
 * viewport layout/overflow, axe contrast, LCP/frame timing on a device and screenshots.
 * Those stay with the browser pass (`tests/e2e/template-*.spec.ts`, CI_CD §10
 * `template-qa.yml`). A PASSED engine run therefore means "the engine checks passed", not
 * "the template is visually verified".
 */

export const QA_MATRIX_VERSION = '1' as const;

/** `template_qa_findings.check_type` values (the DB column comment lists these kinds). */
export const QA_CHECK_TYPES = [
  'render',
  'layout_overflow',
  'contrast',
  'perf_budget',
  'licence',
  'language',
  'combination',
  'webview',
] as const;
export type QaCheckType = (typeof QA_CHECK_TYPES)[number];

/** `template_qa_findings.severity` enum (packages/db/prisma/schema.prisma). */
export const QA_SEVERITIES = ['BLOCKER', 'MAJOR', 'MINOR', 'INFO'] as const;
export type QaSeverity = (typeof QA_SEVERITIES)[number];

// ------------------------------------------------------------------------------- config data

export interface QaDeviceProfile {
  readonly id: string;
  readonly label: string;
  readonly viewportWidthPx: number;
  readonly viewportHeightPx: number;
}

export const QA_DEVICES: readonly QaDeviceProfile[] = [
  { id: 'mobile', label: 'Mobile 390×844', viewportWidthPx: 390, viewportHeightPx: 844 },
  { id: 'desktop', label: 'Desktop 1440×900', viewportWidthPx: 1440, viewportHeightPx: 900 },
];

export interface QaInAppBrowserProfile {
  readonly id: string;
  readonly label: string;
  /** Representative in-app-browser user-agent string (data; update as the real apps change). */
  readonly userAgent: string;
  /** The token the detector matches inside the user agent. */
  readonly token: string;
}

export const QA_IN_APP_BROWSER_PROFILES: readonly QaInAppBrowserProfile[] = [
  {
    id: 'whatsapp',
    label: 'WhatsApp in-app browser (Android)',
    token: 'WhatsApp/',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A.231005.007) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 WhatsApp/2.24.10.9',
  },
  {
    id: 'instagram',
    label: 'Instagram in-app browser (Android)',
    token: 'Instagram ',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Instagram 320.0.0.26.107 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8; shiba; shiba; en_US; 539153749)',
  },
  {
    id: 'facebook',
    label: 'Facebook in-app browser (Android)',
    token: 'FBAN/',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-G991B Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 [FBAN/FB4A;FBAV/470.0.0.64.107;FBDV/SM-G991B;FBLC/en_US;]',
  },
  {
    id: 'telegram',
    label: 'Telegram in-app browser (Android)',
    token: 'Telegram-Android/',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Telegram-Android/10.14.2 (Google Pixel 8; Android 14; SDK 34; HIGH)',
  },
];

/** Detect the in-app-browser profile of a user agent, or `null` for a plain browser. */
export function detectInAppBrowser(
  userAgent: string,
  profiles: readonly QaInAppBrowserProfile[] = QA_IN_APP_BROWSER_PROFILES,
): QaInAppBrowserProfile | null {
  return profiles.find((profile) => userAgent.includes(profile.token)) ?? null;
}

export const QA_NAME_SHAPES = ['short', 'long'] as const;
export type QaNameShape = (typeof QA_NAME_SHAPES)[number];

export interface QaNameSample {
  readonly short: string;
  readonly long: string;
}

/**
 * Long and short guest names in each of the seven OD-10 launch scripts (synthetic test
 * strings — not real people). Every sample fits the guest-name slot ceiling (80 characters).
 */
export const QA_NAME_SAMPLES: Readonly<Record<string, QaNameSample>> = {
  en: { short: 'Om', long: 'Alexandria-Cassandra Featherstonehaugh-Wolfeschlegel' },
  hi: { short: 'राम', long: 'रामकृष्णवेंकटेश्वरसुब्रमण्यमआदित्यनारायणशर्मा' },
  mr: { short: 'शिव', long: 'शिवाजीराजेभोसलेपाटीलदेशमुखजाधवराव' },
  gu: { short: 'હરિ', long: 'ઘનશ્યામકૃષ્ણવેંકટેશ્વરસુબ્રહ્મણ્યઆદિત્યનારાયણ' },
  bn: { short: 'হরি', long: 'শ্রীরামকৃষ্ণবেঙ্কটেশ্বরসুব্রহ্মণ্যমআদিত্যনারায়ণ' },
  ta: { short: 'ராம்', long: 'ராமகிருஷ்ணவெங்கடேசுவரசுப்பிரமணியம்ஆதித்யநாராயணன்' },
  te: { short: 'రామ్', long: 'రామకృష్ణవెంకటేశ్వరసుబ్రహ్మణ్యమాదిత్యనారాయణశర్మ' },
};

export interface QaNetworkProfile {
  readonly id: string;
  readonly label: string;
  readonly latencyMs: number;
  /** Downlink in kilobits per second (1 kbps = 1000 bits/s). */
  readonly downKbps: number;
  readonly upKbps: number;
  /** NFR-PF-05: ≤ 600 KB before user interaction (600 × 1024 bytes). */
  readonly maxInitialTransferBytes: number;
  readonly maxEstimatedLoadMs: number;
}

export const QA_NETWORK_PROFILES: readonly QaNetworkProfile[] = [
  {
    id: 'slow-3g',
    label: 'Slow 3G (400 kbps down, 400 ms RTT)',
    latencyMs: 400,
    downKbps: 400,
    upKbps: 400,
    maxInitialTransferBytes: 614_400,
    maxEstimatedLoadMs: 15_000,
  },
];

export const QA_CEREMONY_COMBINATION_MODES = ['none', 'single', 'pairwise', 'all'] as const;
export type QaCeremonyCombinationMode = (typeof QA_CEREMONY_COMBINATION_MODES)[number];

export interface QaCeremonyCombination {
  readonly id: string;
  readonly label: string;
  readonly ticks: readonly string[];
}

/**
 * The function combinations a multi-ceremony template is QA-tested with (CI_CD §10 /
 * FR-REN-11: all-on, each single function, pairwise — plus zero ticks for `functionsEmpty`).
 */
export function ceremonyCombinations(
  functions: readonly { readonly id: string }[],
  modes: readonly QaCeremonyCombinationMode[] = QA_CEREMONY_COMBINATION_MODES,
): QaCeremonyCombination[] {
  const ids = functions.map((fn) => fn.id);
  const out: QaCeremonyCombination[] = [];
  if (modes.includes('none')) {
    out.push({ id: 'none', label: 'no functions ticked', ticks: [] });
  }
  if (modes.includes('single')) {
    for (const id of ids) out.push({ id: `single:${id}`, label: `only ${id}`, ticks: [id] });
  }
  if (modes.includes('pairwise')) {
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = ids[i];
        const b = ids[j];
        if (a === undefined || b === undefined) continue;
        out.push({ id: `pair:${a}+${b}`, label: `${a} + ${b}`, ticks: [a, b] });
      }
    }
  }
  if (modes.includes('all')) {
    out.push({ id: 'all', label: 'all functions ticked', ticks: ids });
  }
  return out;
}

export interface QaMatrixConfig {
  readonly devices: readonly QaDeviceProfile[];
  readonly inAppBrowsers: readonly QaInAppBrowserProfile[];
  readonly languages: readonly string[];
  readonly nameShapes: readonly QaNameShape[];
  readonly nameSamples: Readonly<Record<string, QaNameSample>>;
  readonly network: QaNetworkProfile;
  readonly combinationModes: readonly QaCeremonyCombinationMode[];
  readonly reducedMotion: readonly boolean[];
}

const DEFAULT_NETWORK_PROFILE = QA_NETWORK_PROFILES[0];
if (DEFAULT_NETWORK_PROFILE === undefined) {
  throw new TypeError('QA_NETWORK_PROFILES must define the slow-3g profile');
}

export const QA_MATRIX_DEFAULTS: QaMatrixConfig = {
  devices: QA_DEVICES,
  inAppBrowsers: QA_IN_APP_BROWSER_PROFILES,
  languages: LAUNCH_LANGUAGES,
  nameShapes: QA_NAME_SHAPES,
  nameSamples: QA_NAME_SAMPLES,
  network: DEFAULT_NETWORK_PROFILE,
  combinationModes: QA_CEREMONY_COMBINATION_MODES,
  reducedMotion: [false, true],
};

// ------------------------------------------------------------------------------- DB contract

export interface TemplateQaFindingRow {
  readonly checkType: QaCheckType;
  readonly context: Readonly<Record<string, unknown>>;
  readonly severity: QaSeverity;
  readonly message: string;
  /** Browser-pass artifacts (screenshots/traces) are storage refs; the engine pass has none. */
  readonly artifacts: null;
}

export interface QaMatrixCell {
  readonly id: string;
  readonly device: string;
  readonly locale: string;
  readonly nameShape: QaNameShape;
  readonly ticks: readonly string[];
  readonly reducedMotion: boolean;
  readonly inAppBrowser: string | null;
  readonly checks: readonly QaCheckType[];
  readonly ok: boolean;
}

export interface QaMatrixManifest {
  readonly matrixVersion: typeof QA_MATRIX_VERSION;
  /** Scope of this run: the deterministic in-memory engine pass. */
  readonly scope: 'engine-in-memory';
  readonly templateId: string;
  readonly templateVersion: string;
  readonly templateKind: TemplateKind;
  readonly mode: LicenceGateMode;
  readonly asOf: string;
  readonly devices: readonly QaDeviceProfile[];
  readonly inAppBrowsers: readonly QaInAppBrowserProfile[];
  readonly languages: readonly string[];
  readonly nameShapes: readonly QaNameShape[];
  readonly nameSamples: Readonly<Record<string, QaNameSample>>;
  readonly network: QaNetworkProfile;
  readonly ceremonyCombinations: readonly QaCeremonyCombination[];
  readonly reducedMotion: readonly boolean[];
  readonly budgets: {
    readonly guestJsGzipKbCeiling: number;
    readonly guestJsGzipBytesMeasured: number;
    readonly lcpMsCeiling: number;
    readonly lcpMsMeasured: number | null;
    readonly slowNetworkMaxInitialTransferBytes: number;
    readonly slowNetworkMaxEstimatedLoadMs: number;
    readonly assetByteLimits: Readonly<Record<string, number>>;
  };
  readonly checksRun: readonly QaCheckType[];
  readonly notMeasuredInEngine: readonly string[];
  readonly cells: readonly QaMatrixCell[];
}

export interface TemplateQaRunRow {
  readonly templateId: string;
  readonly templateVersion: string;
  readonly matrix: QaMatrixManifest;
  readonly status: 'PASSED' | 'FAILED';
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly triggeredBy: string | null;
}

/**
 * The result of one QA run, shaped for `template_qa_runs` (the `run` row) and
 * `template_qa_findings` (the `findings` rows: `run_id`, `id`, `created_at` are assigned at
 * insert time; `template_version_id` maps from `run.templateId` + `run.templateVersion`
 * when P6-28 persists the version).
 */
export interface TemplateQaResult {
  readonly run: TemplateQaRunRow;
  readonly findings: readonly TemplateQaFindingRow[];
}

export interface QaMeasurements {
  /** Measured guest client bundle size in gzip bytes (e.g. from `scripts/bundle-size.mjs`). */
  readonly guestJsGzipBytes: number;
  /** Optional measured LCP in ms (browser pass); when omitted the LCP budget is not checked. */
  readonly lcpMs?: number;
}

export interface RunTemplateQaInput {
  readonly template: TemplatePackage;
  readonly content: HostContent;
  readonly mode: LicenceGateMode;
  /** Date the licence expiry check runs for (`YYYY-MM-DD`) — deterministic, no clock. */
  readonly asOf: string;
  readonly measurements: QaMeasurements;
  readonly matrix?: QaMatrixConfig;
  readonly startedAt?: string | null;
  readonly finishedAt?: string | null;
  readonly triggeredBy?: string | null;
}

// ------------------------------------------------------------------------------------ runner

function qaFinding(
  checkType: QaCheckType,
  severity: QaSeverity,
  code: string,
  message: string,
  context: Readonly<Record<string, unknown>>,
): TemplateQaFindingRow {
  return { checkType, context: { ...context, code }, severity, message, artifacts: null };
}

interface CellSpec {
  readonly device: string;
  readonly locale: string;
  readonly nameShape: QaNameShape;
  readonly ticks: readonly string[];
  readonly reducedMotion: boolean;
  readonly inAppBrowser: string | null;
}

function cellId(spec: CellSpec): string {
  const ticks = spec.ticks.length === 0 ? 'none' : spec.ticks.join('+');
  return `${spec.device}|${spec.locale}|${spec.nameShape}|${ticks}|motion:${
    spec.reducedMotion ? 'on' : 'off'
  }|ua:${spec.inAppBrowser ?? 'none'}`;
}

function buildCellSpecs(
  config: QaMatrixConfig,
  defaultLocale: string,
  declaredLanguages: readonly string[],
  functionIds: readonly string[],
  combinations: readonly QaCeremonyCombination[],
): CellSpec[] {
  const driver = config.devices[0];
  if (driver === undefined) {
    throw new TypeError('QA matrix config needs at least one device profile');
  }
  const specs = new Map<string, CellSpec>();
  const add = (spec: CellSpec): void => {
    const id = cellId(spec);
    if (!specs.has(id)) specs.set(id, spec);
  };

  // Devices × reduced motion: one baseline cell each.
  for (const device of config.devices) {
    for (const reducedMotion of config.reducedMotion) {
      add({
        device: device.id,
        locale: defaultLocale,
        nameShape: 'short',
        ticks: functionIds,
        reducedMotion,
        inAppBrowser: null,
      });
    }
  }
  // 7 launch languages × long/short names.
  for (const locale of config.languages) {
    if (!declaredLanguages.includes(locale)) continue;
    for (const nameShape of config.nameShapes) {
      add({
        device: driver.id,
        locale,
        nameShape,
        ticks: functionIds,
        reducedMotion: false,
        inAppBrowser: null,
      });
    }
  }
  // Ceremony combinations (ticked-only).
  for (const combination of combinations) {
    add({
      device: driver.id,
      locale: defaultLocale,
      nameShape: 'short',
      ticks: combination.ticks,
      reducedMotion: false,
      inAppBrowser: null,
    });
  }
  // In-app browser user agents.
  for (const browser of config.inAppBrowsers) {
    add({
      device: driver.id,
      locale: defaultLocale,
      nameShape: 'short',
      ticks: functionIds,
      reducedMotion: false,
      inAppBrowser: browser.id,
    });
  }
  return [...specs.values()];
}

function compositionSignature(ids: readonly string[]): string {
  return JSON.stringify([...ids].sort());
}

/**
 * Run the QA matrix for one template package. Deterministic: same input → same result
 * (no clock, no randomness, findings sorted).
 */
export function runTemplateQa(input: RunTemplateQaInput): TemplateQaResult {
  const { template, content, mode, asOf } = input;
  const config = input.matrix ?? QA_MATRIX_DEFAULTS;
  if (config.devices.length === 0) {
    throw new TypeError('QA matrix config needs at least one device profile');
  }
  for (const locale of config.languages) {
    if (config.nameSamples[locale] === undefined) {
      throw new TypeError(`QA matrix config has no name samples for locale '${locale}'`);
    }
  }
  const measurements = input.measurements;
  if (!Number.isFinite(measurements.guestJsGzipBytes) || measurements.guestJsGzipBytes < 0) {
    throw new TypeError('measurements.guestJsGzipBytes must be a non-negative number');
  }

  const manifest = template.manifest;
  const declaredLanguages = manifest.languages;
  const defaultLocale = manifest.defaultLocale;
  const functionIds = content.functions.map((fn) => fn.id);
  const combinations = ceremonyCombinations(content.functions, config.combinationModes);
  const findings: TemplateQaFindingRow[] = [];

  // --- licence check (the OD-35/OD-29 gate for this run's mode + asOf) ---
  const gate = evaluateLicenceGate({ template, mode, asOf });
  for (const gateFinding of gate.findings) {
    findings.push({
      checkType: 'licence',
      context: {
        code: gateFinding.code,
        assetId: gateFinding.assetId,
        state: gateFinding.state,
        mode,
      },
      severity: gateFinding.severity,
      message: gateFinding.message,
      artifacts: null,
    });
  }

  // --- budget checks (declared ceilings, measured JS gzip, asset sizes, slow network) ---
  if (manifest.perfBudget.guestJsGzipKb > 150) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'DECLARED_JS_BUDGET_ABOVE_CEILING',
        `manifest declares guestJsGzipKb ${manifest.perfBudget.guestJsGzipKb}; the ceiling is 150 KB`,
        { declared: manifest.perfBudget.guestJsGzipKb, ceiling: 150 },
      ),
    );
  }
  if (manifest.perfBudget.lcpMs > 2500) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'DECLARED_LCP_BUDGET_ABOVE_CEILING',
        `manifest declares lcpMs ${manifest.perfBudget.lcpMs}; the ceiling is 2500 ms`,
        { declared: manifest.perfBudget.lcpMs, ceiling: 2500 },
      ),
    );
  }
  if (measurements.guestJsGzipBytes > manifest.perfBudget.guestJsGzipKb * 1024) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'GUEST_JS_BUDGET_EXCEEDED',
        `measured guest JS gzip ${measurements.guestJsGzipBytes} bytes exceeds the template budget of ${manifest.perfBudget.guestJsGzipKb} KB`,
        {
          measuredBytes: measurements.guestJsGzipBytes,
          budgetKb: manifest.perfBudget.guestJsGzipKb,
        },
      ),
    );
  }
  if (measurements.lcpMs !== undefined && measurements.lcpMs > manifest.perfBudget.lcpMs) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'LCP_BUDGET_EXCEEDED',
        `measured LCP ${measurements.lcpMs} ms exceeds the template budget of ${manifest.perfBudget.lcpMs} ms`,
        { measuredMs: measurements.lcpMs, budgetMs: manifest.perfBudget.lcpMs },
      ),
    );
  }
  for (const asset of manifest.assets) {
    const limit = DEFAULT_ASSET_INTAKE_LIMITS.perKindBytes[asset.kind];
    if (asset.bytes > limit) {
      findings.push(
        qaFinding(
          'perf_budget',
          'BLOCKER',
          'ASSET_BUDGET_EXCEEDED',
          `asset '${asset.id}' is ${asset.bytes} bytes; the ${asset.kind} budget is ${limit} bytes`,
          { assetId: asset.id, kind: asset.kind, bytes: asset.bytes, limit },
        ),
      );
    }
  }
  const networkProbe = composeGuestView({
    template,
    content,
    guest: { firstName: 'Network Probe', locale: defaultLocale, functionTicks: functionIds },
  });
  const assetBytes = networkProbe.assets.reduce((sum, asset) => sum + asset.bytes, 0);
  const initialTransferBytes = measurements.guestJsGzipBytes + assetBytes;
  const estimatedLoadMs =
    config.network.latencyMs + (initialTransferBytes * 8) / config.network.downKbps;
  if (initialTransferBytes > config.network.maxInitialTransferBytes) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'SLOW_NETWORK_TRANSFER_BUDGET_EXCEEDED',
        `initial transfer ${initialTransferBytes} bytes (JS gzip + ticked assets) exceeds the ${config.network.id} budget of ${config.network.maxInitialTransferBytes} bytes`,
        {
          network: config.network.id,
          initialTransferBytes,
          budgetBytes: config.network.maxInitialTransferBytes,
        },
      ),
    );
  }
  if (estimatedLoadMs > config.network.maxEstimatedLoadMs) {
    findings.push(
      qaFinding(
        'perf_budget',
        'BLOCKER',
        'SLOW_NETWORK_LOAD_BUDGET_EXCEEDED',
        `estimated load ${Math.round(estimatedLoadMs)} ms on ${config.network.id} exceeds ${config.network.maxEstimatedLoadMs} ms`,
        {
          network: config.network.id,
          estimatedLoadMs: Math.round(estimatedLoadMs),
          budgetMs: config.network.maxEstimatedLoadMs,
        },
      ),
    );
  }

  // --- language coverage: every configured launch language must be declared ---
  for (const locale of config.languages) {
    if (!declaredLanguages.includes(locale)) {
      findings.push(
        qaFinding(
          'language',
          'BLOCKER',
          'TEMPLATE_LANGUAGE_MISSING',
          `template does not declare launch language '${locale}' (FR-REN-11 covers all ${config.languages.length} launch languages)`,
          { locale },
        ),
      );
    }
  }

  // --- render cells ---
  const adapter = KIND_ADAPTERS[manifest.kind];
  const cells: QaMatrixCell[] = [];
  const renderSupported = adapter.renderer === 'web-invitation';
  if (!renderSupported) {
    findings.push(
      qaFinding(
        'render',
        'BLOCKER',
        'KIND_NOT_IMPLEMENTED',
        `template kind '${manifest.kind}' has no renderer in this engine pass (${adapter.note})`,
        { kind: manifest.kind },
      ),
    );
  } else {
    const specs = buildCellSpecs(
      config,
      defaultLocale,
      declaredLanguages,
      functionIds,
      combinations,
    );
    for (const spec of specs) {
      const id = cellId(spec);
      const phone = config.devices.find((device) => device.id === spec.device);
      const sample = config.nameSamples[spec.locale];
      if (sample === undefined) continue;
      const name = sample[spec.nameShape];
      const inAppBrowser = spec.inAppBrowser !== null;
      const tier = selectRenderTier(manifest.kind, {
        reducedMotion: spec.reducedMotion,
        inAppBrowser,
        webglAvailable: inAppBrowser,
        ...(inAppBrowser ? { requestedTier: '3d-high' as const } : {}),
      });
      const guest: GuestContext = {
        firstName: name,
        locale: spec.locale,
        functionTicks: [...spec.ticks],
      };
      const cellFindings: TemplateQaFindingRow[] = [];
      const baseContext: Record<string, unknown> = {
        cell: id,
        device: spec.device,
        viewportWidthPx: phone?.viewportWidthPx ?? null,
        locale: spec.locale,
        nameShape: spec.nameShape,
        ticks: spec.ticks,
        reducedMotion: spec.reducedMotion,
        inAppBrowser: spec.inAppBrowser,
        tier,
      };

      let payload: ReturnType<typeof composeGuestView> | null = null;
      let html = '';
      try {
        payload = composeGuestView({ template, content, guest, tier });
        html = renderInvitationDocument({ template, content, guest, tier });
      } catch (error) {
        cellFindings.push(
          qaFinding(
            'render',
            'BLOCKER',
            'RENDER_THREW',
            `cell ${id} failed to render: ${error instanceof Error ? error.message : String(error)}`,
            baseContext,
          ),
        );
      }

      if (payload !== null) {
        const payloadJson = JSON.stringify(payload);
        // Text comparisons below run against the HTML-escaped markup, so decode the
        // standard entities first — a name or function like "Dance & Party" renders as
        // "Dance &amp; Party" and must still match (engine bug fixed in TPL-COPY-1).
        const htmlText = html
          .replaceAll('&amp;', '&')
          .replaceAll('&lt;', '<')
          .replaceAll('&gt;', '>')
          .replaceAll('&quot;', '"')
          .replaceAll('&#39;', "'")
          .replaceAll('&#x27;', "'");

        // render: document shell, viewport meta, tier marker
        if (
          !html.startsWith('<!doctype html>') ||
          !html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">') ||
          !html.includes(`data-tier="${tier}"`)
        ) {
          cellFindings.push(
            qaFinding(
              'render',
              'BLOCKER',
              'RENDER_DOCUMENT_INVALID',
              `cell ${id} document is missing the doctype, viewport meta or data-tier="${tier}" marker`,
              baseContext,
            ),
          );
        }

        // render: reduced motion collapses the tier to static and keeps the CSS guards
        if (spec.reducedMotion) {
          if (tier !== 'static') {
            cellFindings.push(
              qaFinding(
                'render',
                'BLOCKER',
                'REDUCED_MOTION_TIER_NOT_STATIC',
                `reduced-motion cell ${id} resolved tier '${tier}' instead of 'static'`,
                baseContext,
              ),
            );
          }
          if (
            !html.includes('@media (prefers-reduced-motion: reduce)') ||
            !html.includes('.ih-inv[data-tier="static"]')
          ) {
            cellFindings.push(
              qaFinding(
                'render',
                'BLOCKER',
                'REDUCED_MOTION_CSS_MISSING',
                `reduced-motion cell ${id} is missing the prefers-reduced-motion / static-tier CSS block`,
                baseContext,
              ),
            );
          }
        }

        // language: lang attribute, script marker, resolved strings bundle, guest name
        if (!html.includes(`<html lang="${spec.locale}"`)) {
          cellFindings.push(
            qaFinding(
              'language',
              'BLOCKER',
              'LOCALE_ATTRIBUTE_MISSING',
              `cell ${id} has no lang="${spec.locale}" on <html>`,
              baseContext,
            ),
          );
        }
        const expectedScript = scriptForLocale(spec.locale) ?? 'latin';
        if (!html.includes(`data-script="${expectedScript}"`)) {
          cellFindings.push(
            qaFinding(
              'language',
              'BLOCKER',
              'SCRIPT_ATTRIBUTE_MISMATCH',
              `cell ${id} does not render data-script="${expectedScript}"`,
              baseContext,
            ),
          );
        }
        const declaredBundle = template.strings[spec.locale] ?? {};
        if (JSON.stringify(payload.strings) !== JSON.stringify(declaredBundle)) {
          cellFindings.push(
            qaFinding(
              'language',
              'BLOCKER',
              'LOCALE_STRINGS_NOT_RESOLVED',
              `cell ${id} resolved strings do not match the declared '${spec.locale}' bundle`,
              baseContext,
            ),
          );
        }
        if (payload.guest.name !== name) {
          cellFindings.push(
            qaFinding(
              'language',
              'BLOCKER',
              'GUEST_NAME_NOT_RENDERED',
              `cell ${id} rendered guest name '${payload.guest.name}' instead of the supplied '${spec.nameShape}' name`,
              baseContext,
            ),
          );
        }
        const letterListed = manifest.sections.some((section) => section.id === 'letter');
        const letterHidden = content.sections?.hidden.includes('letter') ?? false;
        if (letterListed && !letterHidden && !htmlText.includes(name)) {
          cellFindings.push(
            qaFinding(
              'language',
              'BLOCKER',
              'GUEST_NAME_MISSING_FROM_HTML',
              `cell ${id} HTML does not contain the guest's ${spec.nameShape} name`,
              baseContext,
            ),
          );
        }

        // combination: only ticked functions, their ceremony sections and their assets
        const expectedTicked = content.functions
          .filter((fn) => spec.ticks.includes(fn.id))
          .map((fn) => fn.id);
        if (
          compositionSignature(payload.functions.map((fn) => fn.id)) !==
          compositionSignature(expectedTicked)
        ) {
          cellFindings.push(
            qaFinding(
              'combination',
              'BLOCKER',
              'FUNCTION_COMPOSITION_MISMATCH',
              `cell ${id} payload functions [${payload.functions
                .map((fn) => fn.id)
                .join(', ')}] do not match the ticked set [${expectedTicked.join(', ')}]`,
              { ...baseContext, expectedTicked },
            ),
          );
        }
        const tickedKinds = new Set(
          content.functions.filter((fn) => spec.ticks.includes(fn.id)).map((fn) => fn.kind),
        );
        // Shared text between ticked and unticked functions (e.g. both dress codes
        // "Formal") is not a leak: collect what the ticked set itself prints and only
        // flag an unticked function's text when the ticked set does not print it too
        // (fixes the TPL-COPY-1 false positive; the payload check stays exact).
        const tickedTexts = new Set<string>();
        for (const fn of content.functions) {
          if (!spec.ticks.includes(fn.id)) continue;
          tickedTexts.add(fn.name);
          if (fn.dressCode !== undefined) tickedTexts.add(fn.dressCode);
        }
        for (const fn of content.functions) {
          if (spec.ticks.includes(fn.id)) {
            if (!htmlText.includes(fn.name)) {
              cellFindings.push(
                qaFinding(
                  'combination',
                  'BLOCKER',
                  'TICKED_FUNCTION_MISSING',
                  `cell ${id} HTML is missing the ticked function '${fn.name}'`,
                  { ...baseContext, functionId: fn.id },
                ),
              );
            }
            continue;
          }
          const leaks: string[] = [];
          if (
            !tickedTexts.has(fn.name) &&
            (htmlText.includes(fn.name) || payloadJson.includes(fn.name))
          ) {
            leaks.push('name');
          }
          if (
            fn.dressCode !== undefined &&
            !tickedTexts.has(fn.dressCode) &&
            (htmlText.includes(fn.dressCode) || payloadJson.includes(fn.dressCode))
          ) {
            leaks.push('dressCode');
          }
          if (html.includes(`data-ceremony-kind="${fn.kind}"`)) leaks.push('ceremonySection');
          if (leaks.length > 0) {
            cellFindings.push(
              qaFinding(
                'combination',
                'BLOCKER',
                'UNTICKED_CEREMONY_LEAK',
                `cell ${id} leaks unticked function '${fn.id}' (${leaks.join(', ')}) into the guest output`,
                { ...baseContext, functionId: fn.id, leaks },
              ),
            );
          }
        }
        for (const asset of manifest.assets) {
          if (asset.ceremonyKind === undefined) continue;
          if (tickedKinds.has(asset.ceremonyKind)) continue;
          if (payloadJson.includes(asset.contentHash)) {
            cellFindings.push(
              qaFinding(
                'combination',
                'BLOCKER',
                'UNTICKED_CEREMONY_ASSET_LEAK',
                `cell ${id} leaks unticked ceremony asset '${asset.id}' into the guest payload`,
                { ...baseContext, assetId: asset.id },
              ),
            );
          }
        }
        if (spec.ticks.length === 0) {
          if (!html.includes('data-section="functionsEmpty"')) {
            cellFindings.push(
              qaFinding(
                'combination',
                'BLOCKER',
                'FUNCTIONS_EMPTY_SECTION_MISSING',
                `cell ${id} has zero ticked functions but no functionsEmpty section`,
                baseContext,
              ),
            );
          }
          if (html.includes('data-ceremony-kind=')) {
            cellFindings.push(
              qaFinding(
                'combination',
                'BLOCKER',
                'UNTICKED_CEREMONY_LEAK',
                `cell ${id} has zero ticked functions but renders a ceremony section`,
                baseContext,
              ),
            );
          }
        } else if (html.includes('data-section="functionsEmpty"')) {
          cellFindings.push(
            qaFinding(
              'combination',
              'BLOCKER',
              'FUNCTIONS_EMPTY_SECTION_UNEXPECTED',
              `cell ${id} has ticked functions but renders the functionsEmpty section`,
              baseContext,
            ),
          );
        }

        // webview: in-app browser UA detection + ADR-015 2d cap
        if (inAppBrowser) {
          const profile = config.inAppBrowsers.find((browser) => browser.id === spec.inAppBrowser);
          if (profile === undefined) {
            cellFindings.push(
              qaFinding(
                'webview',
                'BLOCKER',
                'UNKNOWN_IN_APP_PROFILE',
                `cell ${id} names unknown in-app browser profile '${spec.inAppBrowser}'`,
                baseContext,
              ),
            );
          } else {
            const detected = detectInAppBrowser(profile.userAgent, config.inAppBrowsers);
            if (detected?.id !== profile.id) {
              cellFindings.push(
                qaFinding(
                  'webview',
                  'BLOCKER',
                  'UA_TOKEN_NOT_DETECTED',
                  `in-app browser profile '${profile.id}' user agent was not detected (token '${profile.token}')`,
                  { ...baseContext, profileId: profile.id },
                ),
              );
            }
            const inAppTier = selectRenderTier(manifest.kind, {
              inAppBrowser: true,
              webglAvailable: true,
              requestedTier: '3d-high',
            });
            if (inAppTier !== '2d') {
              cellFindings.push(
                qaFinding(
                  'webview',
                  'BLOCKER',
                  'IN_APP_BROWSER_3D_NOT_BLOCKED',
                  `in-app browser resolved tier '${inAppTier}' instead of '2d' (ADR-015 §1)`,
                  { ...baseContext, inAppTier },
                ),
              );
            }
            if (tier !== '2d') {
              cellFindings.push(
                qaFinding(
                  'webview',
                  'BLOCKER',
                  'IN_APP_BROWSER_TIER_NOT_2D',
                  `in-app browser cell ${id} rendered tier '${tier}' instead of '2d'`,
                  baseContext,
                ),
              );
            }
          }
        }
      }

      const checks: QaCheckType[] = ['render', 'language', 'combination'];
      if (inAppBrowser) checks.push('webview');
      cells.push({
        id,
        device: spec.device,
        locale: spec.locale,
        nameShape: spec.nameShape,
        ticks: [...spec.ticks],
        reducedMotion: spec.reducedMotion,
        inAppBrowser: spec.inAppBrowser,
        checks,
        ok: cellFindings.length === 0,
      });
      findings.push(...cellFindings);
    }
  }

  // Deterministic order: check type, severity, message, context.
  findings.sort((a, b) => {
    const checkOrder = QA_CHECK_TYPES.indexOf(a.checkType) - QA_CHECK_TYPES.indexOf(b.checkType);
    if (checkOrder !== 0) return checkOrder;
    const severityOrder = QA_SEVERITIES.indexOf(a.severity) - QA_SEVERITIES.indexOf(b.severity);
    if (severityOrder !== 0) return severityOrder;
    if (a.message !== b.message) return a.message < b.message ? -1 : 1;
    const ac = JSON.stringify(a.context);
    const bc = JSON.stringify(b.context);
    return ac < bc ? -1 : ac > bc ? 1 : 0;
  });

  const status: 'PASSED' | 'FAILED' = findings.some((f) => f.severity === 'BLOCKER')
    ? 'FAILED'
    : 'PASSED';

  const checksRun: QaCheckType[] = [
    'render',
    'perf_budget',
    'licence',
    'language',
    'combination',
    'webview',
  ];
  const matrix: QaMatrixManifest = {
    matrixVersion: QA_MATRIX_VERSION,
    scope: 'engine-in-memory',
    templateId: manifest.id,
    templateVersion: manifest.version,
    templateKind: manifest.kind,
    mode,
    asOf,
    devices: config.devices,
    inAppBrowsers: config.inAppBrowsers,
    languages: config.languages,
    nameShapes: config.nameShapes,
    nameSamples: config.nameSamples,
    network: config.network,
    ceremonyCombinations: combinations,
    reducedMotion: config.reducedMotion,
    budgets: {
      guestJsGzipKbCeiling: manifest.perfBudget.guestJsGzipKb,
      guestJsGzipBytesMeasured: measurements.guestJsGzipBytes,
      lcpMsCeiling: manifest.perfBudget.lcpMs,
      lcpMsMeasured: measurements.lcpMs ?? null,
      slowNetworkMaxInitialTransferBytes: config.network.maxInitialTransferBytes,
      slowNetworkMaxEstimatedLoadMs: config.network.maxEstimatedLoadMs,
      assetByteLimits: DEFAULT_ASSET_INTAKE_LIMITS.perKindBytes,
    },
    checksRun,
    notMeasuredInEngine: [
      'layout_overflow (real viewport layout)',
      'contrast (axe)',
      'LCP / frame timing on a device or headless browser',
      'screenshots and traces (storage artifacts)',
    ],
    cells,
  };

  const run: TemplateQaRunRow = {
    templateId: manifest.id,
    templateVersion: manifest.version,
    matrix,
    status,
    startedAt: input.startedAt ?? null,
    finishedAt: input.finishedAt ?? null,
    triggeredBy: input.triggeredBy ?? null,
  };

  return { run, findings };
}
