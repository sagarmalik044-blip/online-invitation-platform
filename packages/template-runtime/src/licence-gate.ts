import {
  NOT_LICENCE_CLEAN_NOTE,
  type LicenceState,
  type TemplatePackage,
} from './contract.ts';

/**
 * Licence gate — the publish-gate hook (TPL-ENGINE-5; OD-35; OD-29; L-6; FR-REN-12).
 *
 * The OD-35 / OD-29 rule made executable:
 *
 *   - every asset must carry a licence state (`licence_clean | third_party_authorised | own`);
 *     an unlabelled asset blocks publish and is named in the finding;
 *   - `public_launch` mode requires every asset to be `own` (ART-2 artwork) or `licence_clean`
 *     — third-party owner-authorised artwork (OD-35/OD-29) is NOT licence-clean and blocks
 *     publish with a finding naming the asset and the mode;
 *   - `local_prototype` mode allows owner-authorised third-party rows, but only when the
 *     row carries the manifest's "not licence-clean" note (`allowedUse`), and the gate
 *     records an INFO finding that the template is local/prototype only;
 *   - an expired licence (`expiresAt` before `asOf`) blocks publish in every mode
 *     (FR-REN-12), as does a `licence_clean` row without a `termsUrl`.
 *
 * Deterministic: the caller passes `asOf` (YYYY-MM-DD); the gate never reads a clock.
 * The mode rules are exported data (R-1): a new environment is a new entry, not a code edit.
 */

export const LICENCE_GATE_MODES = ['local_prototype', 'public_launch'] as const;
export type LicenceGateMode = (typeof LICENCE_GATE_MODES)[number];

export interface LicenceGateModeRule {
  readonly allowedStates: readonly LicenceState[];
  readonly description: string;
}

export const LICENCE_GATE_RULES: Readonly<Record<LicenceGateMode, LicenceGateModeRule>> = {
  local_prototype: {
    allowedStates: ['own', 'licence_clean', 'third_party_authorised'],
    description:
      'Local / prototype only (OD-29, OD-35): third_party_authorised rows are allowed with the "not licence-clean" note; never a public deployment.',
  },
  public_launch: {
    allowedStates: ['own', 'licence_clean'],
    description:
      'Public launch: every asset is own (ART-2) or licence_clean; OD-35/OD-29 third-party art is not licence-clean and blocks publish.',
  },
};

export const LICENCE_GATE_CODES = [
  'LICENCE_UNLABELLED',
  'LICENCE_STATE_NOT_ALLOWED',
  'LICENCE_NOT_CLEAN_NOTE_MISSING',
  'LICENCE_THIRD_PARTY_LOCAL_ONLY',
  'LICENCE_TERMS_MISSING',
  'LICENCE_EXPIRED',
] as const;
export type LicenceGateCode = (typeof LICENCE_GATE_CODES)[number];

export interface LicenceGateFinding {
  readonly assetId: string;
  readonly code: LicenceGateCode;
  readonly severity: 'BLOCKER' | 'INFO';
  readonly state: LicenceState | null;
  readonly message: string;
}

export interface LicenceGateInput {
  readonly template: TemplatePackage;
  readonly mode: LicenceGateMode;
  readonly asOf: string;
}

export interface LicenceGateResult {
  readonly ok: boolean;
  readonly mode: LicenceGateMode;
  readonly asOf: string;
  readonly allowedStates: readonly LicenceState[];
  readonly checkedAssets: number;
  readonly findings: readonly LicenceGateFinding[];
}

export type LicencePublishGateHook = (template: TemplatePackage) => LicenceGateResult;

const AS_OF_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Evaluate the licence gate for one template package in one environment mode.
 * `ok` is false when any BLOCKER finding exists; findings name the asset id.
 */
export function evaluateLicenceGate(input: LicenceGateInput): LicenceGateResult {
  const { template, mode, asOf } = input;
  if (!AS_OF_RE.test(asOf)) {
    throw new TypeError(`licence gate: asOf must be YYYY-MM-DD, got '${asOf}'`);
  }
  const rule = LICENCE_GATE_RULES[mode];
  const findings: LicenceGateFinding[] = [];
  const assets = template.manifest.assets;

  for (const asset of assets) {
    const licence = asset.licence;
    if (licence === undefined) {
      findings.push({
        assetId: asset.id,
        code: 'LICENCE_UNLABELLED',
        severity: 'BLOCKER',
        state: null,
        message: `asset '${asset.id}' has no licence state (OD-35, L-6): label it licence_clean | third_party_authorised | own`,
      });
      continue;
    }

    const { state } = licence;
    if (!rule.allowedStates.includes(state)) {
      findings.push({
        assetId: asset.id,
        code: 'LICENCE_STATE_NOT_ALLOWED',
        severity: 'BLOCKER',
        state,
        message: `asset '${asset.id}' is ${state}; mode '${mode}' allows only ${rule.allowedStates.join(
          ', ',
        )} — OD-35/OD-29 third-party art is not licence-clean and needs ART-2 own artwork or a licence before public launch`,
      });
    } else if (state === 'third_party_authorised') {
      if (!NOT_LICENCE_CLEAN_NOTE.test(licence.allowedUse)) {
        findings.push({
          assetId: asset.id,
          code: 'LICENCE_NOT_CLEAN_NOTE_MISSING',
          severity: 'BLOCKER',
          state,
          message: `asset '${asset.id}' is third_party_authorised but its allowedUse has no "not licence-clean" note (OD-35/OD-29 rights convention)`,
        });
      } else {
        findings.push({
          assetId: asset.id,
          code: 'LICENCE_THIRD_PARTY_LOCAL_ONLY',
          severity: 'INFO',
          state,
          message: `asset '${asset.id}' is third_party_authorised — not licence-clean (OD-35/OD-29); allowed in '${mode}' only, never for public launch`,
        });
      }
    }

    if (state === 'licence_clean' && licence.termsUrl === undefined) {
      findings.push({
        assetId: asset.id,
        code: 'LICENCE_TERMS_MISSING',
        severity: 'BLOCKER',
        state,
        message: `asset '${asset.id}' is licence_clean but has no termsUrl (FR-REN-12: the licence must be readable)`,
      });
    }

    if (licence.expiresAt !== undefined && licence.expiresAt < asOf) {
      findings.push({
        assetId: asset.id,
        code: 'LICENCE_EXPIRED',
        severity: 'BLOCKER',
        state,
        message: `asset '${asset.id}' licence expired on ${licence.expiresAt} (as of ${asOf}) — FR-REN-12 blocks publish`,
      });
    }
  }

  return {
    ok: !findings.some((finding) => finding.severity === 'BLOCKER'),
    mode,
    asOf,
    allowedStates: rule.allowedStates,
    checkedAssets: assets.length,
    findings,
  };
}

/**
 * The publish-gate hook: build it once per environment with the mode and the date the gate
 * runs for, then call it with a template package. The hook is pure and returns the same
 * `LicenceGateResult` the direct call returns.
 */
export function createLicenceGateHook(config: {
  readonly mode: LicenceGateMode;
  readonly asOf: string;
}): LicencePublishGateHook {
  return (template: TemplatePackage) =>
    evaluateLicenceGate({ template, mode: config.mode, asOf: config.asOf });
}
