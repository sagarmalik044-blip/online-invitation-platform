import { createHash } from 'node:crypto';
import {
  parseTemplatePackage,
  type AssetKind,
  type AssetLicence,
  type AssetRef,
  type LicenceState,
  type ValidationIssue,
} from './contract.ts';

/**
 * Template asset intake pipeline (TPL-ENGINE-5; ADR-003; FR-REN-12; OD-35/OD-29).
 *
 * One asset package moves through the stages in this fixed order, every stage traceable:
 *
 *   quarantine  ->  bytes limit  ->  sha256  ->  scan hook  ->  licence state
 *               ->  manifest row (template package)  ->  db contract (`template_assets` + `licenses`)
 *
 * The pipeline is deterministic and side-effect free except through the injected
 * `AssetQuarantine` and `AssetScanHook` (both have dev implementations here). A package is
 * accepted only when EVERY asset passes every stage; when any asset fails, nothing is
 * committed out of quarantine. Config-as-data (R-1): the byte limits are exported data
 * (`DEFAULT_ASSET_INTAKE_LIMITS`) and can be overridden per call; the scan hook is injected
 * (the default `devScanStub` is a stub, NOT an antivirus scan — production wires Windows
 * Defender `MpCmdRun -Scan -ScanType 3` per the ART-1B procedure).
 *
 * Refusals (issue codes, `ValidationIssue[]`):
 *   ASSET_FILE_MISSING / ASSET_FILE_UNKNOWN / ASSET_FILE_DUPLICATE
 *   ASSET_EMPTY / ASSET_TOO_LARGE / ASSET_BYTES_MISMATCH / PACKAGE_TOO_LARGE
 *   ASSET_HASH_MISMATCH
 *   ASSET_SCAN_FAILED / ASSET_SCAN_ERROR
 *   ASSET_LICENCE_MISSING
 *
 * The DB contract shapes mirror `template_assets` (kind uppercase enum, storage_key,
 * content_hash, bytes, mime, license_id) and `licenses` (source, terms_url, allowed_use,
 * attribution, expires_at). Two gaps are deliberately contract-level and NOT migrated here
 * (listed for ih-chief on the card): `licenses` has no structured `clearance_state` column,
 * and `licenses.terms_url` is NOT NULL while own artwork has no terms page.
 */

export const ASSET_INTAKE_VERSION = '1';

/** Package asset kind -> `AssetKind` enum value in `packages/db/prisma/schema.prisma`. */
export const ASSET_KIND_TO_DB_KIND = {
  image: 'IMAGE',
  font: 'FONT',
  audio: 'AUDIO',
  model: 'MODEL_GLB',
  previewImage: 'PREVIEW_IMAGE',
  previewVideo: 'PREVIEW_VIDEO',
} as const;

export type DbAssetKind = (typeof ASSET_KIND_TO_DB_KIND)[AssetKind];

/**
 * Byte ceilings for the intake pipeline (config-as-data, R-1). Overridable per call.
 *
 *   font      122,880 B (120 KB) — NFR-PF-08: ≤ 120 KB per script on first render
 *   audio   1,572,864 B (1.5 MB) — NFR-PF-10: ≤ 1.5 MB per track
 *   model   4,194,304 B (4 MB)   — NFR-PF-07: high-tier 3D assets ≤ 4 MB
 *   image / previewImage 4 MB, previewVideo 20 MB, package total 50 MB — intake defaults
 */
export interface AssetIntakeLimits {
  readonly perKindBytes: Readonly<Record<AssetKind, number>>;
  readonly totalBytes: number;
}

export const DEFAULT_ASSET_INTAKE_LIMITS: AssetIntakeLimits = {
  perKindBytes: {
    image: 4_194_304,
    font: 122_880,
    audio: 1_572_864,
    model: 4_194_304,
    previewImage: 4_194_304,
    previewVideo: 20_971_520,
  },
  totalBytes: 52_428_800,
};

// ---------------------------------------------------------------------------------- quarantine

export interface QuarantineStagedAsset {
  readonly quarantineId: string;
  readonly assetId: string;
  readonly bytes: number;
}

export interface QuarantineCommit {
  readonly quarantineId: string;
  readonly storageKey: string;
}

/**
 * The quarantine staging area. Bytes are copied in (`stage`) and stay unusable until the
 * whole package passes every check (`commit`); a refused package releases every staged item
 * (`release`) and nothing reaches the package or the object store.
 */
export interface AssetQuarantine {
  stage(assetId: string, bytes: Uint8Array): QuarantineStagedAsset;
  commit(quarantineId: string, storageKey: string): void;
  release(quarantineId: string): void;
  readonly committed: readonly QuarantineCommit[];
  readonly released: readonly string[];
  readonly pending: readonly string[];
}

/** In-memory quarantine for the engine pass and tests (P6-28 wires object storage). */
export function createMemoryQuarantine(): AssetQuarantine {
  const staged = new Map<string, { assetId: string; bytes: Uint8Array }>();
  const committed: QuarantineCommit[] = [];
  const released: string[] = [];
  let counter = 0;
  return {
    stage(assetId, bytes) {
      counter += 1;
      const quarantineId = `q-${counter}`;
      staged.set(quarantineId, { assetId, bytes: Uint8Array.from(bytes) });
      return { quarantineId, assetId, bytes: bytes.length };
    },
    commit(quarantineId, storageKey) {
      if (!staged.has(quarantineId)) {
        throw new TypeError(`quarantine: unknown quarantine id '${quarantineId}'`);
      }
      staged.delete(quarantineId);
      committed.push({ quarantineId, storageKey });
    },
    release(quarantineId) {
      if (!staged.has(quarantineId)) return;
      staged.delete(quarantineId);
      released.push(quarantineId);
    },
    get committed() {
      return committed;
    },
    get released() {
      return released;
    },
    get pending() {
      return [...staged.keys()];
    },
  };
}

// ---------------------------------------------------------------------------------- scan hook

export interface AssetScanRequest {
  readonly assetId: string;
  readonly mime: string;
  readonly bytes: Uint8Array;
  readonly sha256: string;
}

export interface AssetScanVerdict {
  readonly clean: boolean;
  readonly scanner: string;
  readonly detail?: string;
}

export type AssetScanHook = (
  request: AssetScanRequest,
) => AssetScanVerdict | Promise<AssetScanVerdict>;

/**
 * DEV STUB — this is NOT an antivirus scan. It returns `clean: true` for every asset and
 * records `scanner: 'dev-stub'` in the intake trace so a run that used the stub is visible.
 * Production replaces it with a hook that runs Defender (`MpCmdRun -Scan -ScanType 3`, the
 * ART-1B procedure) and returns its real verdict.
 */
export const devScanStub: AssetScanHook = (request) => ({
  clean: true,
  scanner: 'dev-stub',
  detail: `dev stub: '${request.assetId}' was not scanned for malware`,
});

// ------------------------------------------------------------------------------ path helpers

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Content-addressed storage key for one asset (hosting replaceable, R-3). */
export function assetStorageKey(contentHash: string): string {
  return `assets/sha256/${contentHash}`;
}

/**
 * Deterministic licence key from the licence row: the same licence metadata produces the
 * same key, so `template_assets.license_id` points at one deduplicated `licenses` row. This
 * is a contract-level key (`lic_<sha256>`); P6-28 maps it to the persisted UUID `licenses.id`.
 */
export function licenceKeyFor(licence: AssetLicence): string {
  const canonical = [
    licence.state,
    licence.source,
    licence.termsUrl ?? '',
    licence.allowedUse,
    licence.attribution ?? '',
    licence.expiresAt ?? '',
  ].join('\u001f');
  return `lic_${createHash('sha256').update(canonical, 'utf8').digest('hex')}`;
}

// ----------------------------------------------------------------------------- intake contract

/** Rows shaped for `template_assets` (packages/db/prisma/schema.prisma). */
export interface TemplateAssetContractRow {
  readonly templateId: string;
  readonly templateVersion: string;
  /** Manifest asset id (package-level name; not a DB column). */
  readonly assetId: string;
  readonly kind: DbAssetKind;
  readonly storageKey: string;
  readonly contentHash: string;
  readonly bytes: number;
  readonly mime: string;
  /** Never null for an accepted asset (`template_assets.license_id` NOT NULL for publishable kinds). */
  readonly licenseId: string;
  /** Structured clearance state — contract-level; the `licenses` table has no column yet (gap). */
  readonly clearanceState: LicenceState;
}

/** Rows shaped for `licenses`. */
export interface LicenceContractRow {
  readonly licenseId: string;
  readonly clearanceState: LicenceState;
  readonly source: string;
  /** `null` for own artwork (the DB column is NOT NULL today — listed as a gap on the card). */
  readonly termsUrl: string | null;
  readonly allowedUse: string;
  readonly attribution: string | null;
  readonly expiresAt: string | null;
}

export type AssetIntakeStage =
  | 'quarantine'
  | 'bytes_limit'
  | 'sha256'
  | 'scan'
  | 'licence'
  | 'manifest_row'
  | 'db_contract';

export const ASSET_INTAKE_STAGES: readonly AssetIntakeStage[] = [
  'quarantine',
  'bytes_limit',
  'sha256',
  'scan',
  'licence',
  'manifest_row',
  'db_contract',
];

export interface IntakeAssetTrace {
  readonly assetId: string;
  /** Stages that passed, in pipeline order. */
  readonly stages: readonly AssetIntakeStage[];
  readonly sha256: string | null;
  readonly scanner: string | null;
}

export interface AssetIntakeFile {
  readonly assetId: string;
  readonly bytes: Uint8Array;
  readonly fileName?: string;
}

export interface AssetIntakeInput {
  /** Untrusted package JSON — parsed with `parseTemplatePackage` first. */
  readonly package: unknown;
  readonly files: readonly AssetIntakeFile[];
  readonly limits?: AssetIntakeLimits;
  readonly scan?: AssetScanHook;
  readonly quarantine?: AssetQuarantine;
}

export interface AcceptedTemplateAssets {
  readonly templateId: string;
  readonly templateVersion: string;
  /** Accepted `manifest.assets[]` rows: content hash, bytes, mime, kind, ceremonyKind, licence. */
  readonly manifestAssets: readonly AssetRef[];
  /** `template_assets` shaped rows. */
  readonly templateAssets: readonly TemplateAssetContractRow[];
  /** `licenses` shaped rows (deduplicated by `licenceKeyFor`). */
  readonly licenses: readonly LicenceContractRow[];
  readonly traces: readonly IntakeAssetTrace[];
  readonly quarantine: {
    readonly committed: readonly string[];
    readonly released: readonly string[];
  };
  readonly limits: AssetIntakeLimits;
}

export type AssetIntakeResult =
  | { readonly ok: true; readonly value: AcceptedTemplateAssets }
  | {
      readonly ok: false;
      readonly issues: readonly ValidationIssue[];
      readonly traces: readonly IntakeAssetTrace[];
      readonly quarantine: {
        readonly committed: readonly string[];
        readonly released: readonly string[];
      };
    };

function licenceRow(licenseId: string, licence: AssetLicence): LicenceContractRow {
  return {
    licenseId,
    clearanceState: licence.state,
    source: licence.source,
    termsUrl: licence.termsUrl ?? null,
    allowedUse: licence.allowedUse,
    attribution: licence.attribution ?? null,
    expiresAt: licence.expiresAt ?? null,
  };
}

/**
 * Run the asset intake pipeline for one template package.
 *
 * Deterministic: same input -> same result. Every refusal is reported as a `ValidationIssue`
 * with a dotted path into the package (`manifest.assets.<i>.*`) or the supplied files
 * (`files.<i>.*`).
 */
export async function intakeTemplateAssets(input: AssetIntakeInput): Promise<AssetIntakeResult> {
  const parsed = parseTemplatePackage(input.package);
  if (!parsed.ok) {
    return {
      ok: false,
      issues: parsed.issues,
      traces: [],
      quarantine: { committed: [], released: [] },
    };
  }
  const pkg = parsed.value;
  const limits = input.limits ?? DEFAULT_ASSET_INTAKE_LIMITS;
  const scan = input.scan ?? devScanStub;
  const quarantine = input.quarantine ?? createMemoryQuarantine();

  const issues: ValidationIssue[] = [];
  const filesById = new Map<string, AssetIntakeFile>();
  input.files.forEach((file, index) => {
    if (filesById.has(file.assetId)) {
      issues.push({
        path: `files.${index}.assetId`,
        code: 'ASSET_FILE_DUPLICATE',
        message: `asset file '${file.assetId}' was supplied more than once`,
      });
    } else {
      filesById.set(file.assetId, file);
    }
  });
  const manifestIds = new Set(pkg.manifest.assets.map((asset) => asset.id));
  input.files.forEach((file, index) => {
    if (!manifestIds.has(file.assetId)) {
      issues.push({
        path: `files.${index}.assetId`,
        code: 'ASSET_FILE_UNKNOWN',
        message: `file '${file.assetId}' does not match any manifest asset`,
      });
    }
  });

  const traces: IntakeAssetTrace[] = [];
  const pendingCommits: { quarantineId: string; storageKey: string }[] = [];
  const manifestAssets: AssetRef[] = [];
  const templateAssets: TemplateAssetContractRow[] = [];
  const licencesByKey = new Map<string, LicenceContractRow>();
  let totalBytes = 0;

  for (let index = 0; index < pkg.manifest.assets.length; index += 1) {
    const asset = pkg.manifest.assets[index];
    if (asset === undefined) continue;
    const stages: AssetIntakeStage[] = [];
    let sha256: string | null = null;
    let scanner: string | null = null;
    let staged: QuarantineStagedAsset | null = null;

    const file = filesById.get(asset.id);
    if (file === undefined) {
      issues.push({
        path: `manifest.assets.${index}.id`,
        code: 'ASSET_FILE_MISSING',
        message: `asset '${asset.id}' is declared in the manifest but no file was supplied`,
      });
      traces.push({ assetId: asset.id, stages, sha256, scanner });
      continue;
    }

    // Stage 1 — quarantine: bytes enter the staging area, never the package directly.
    staged = quarantine.stage(asset.id, file.bytes);
    stages.push('quarantine');

    let failed = false;

    // Stage 2 — bytes limit (per kind, plus declared size and package total).
    const bytes = file.bytes;
    totalBytes += bytes.length;
    const limit = limits.perKindBytes[asset.kind];
    if (bytes.length === 0) {
      issues.push({
        path: `manifest.assets.${index}.bytes`,
        code: 'ASSET_EMPTY',
        message: `asset '${asset.id}' is empty (0 bytes)`,
      });
      failed = true;
    } else if (bytes.length > limit) {
      issues.push({
        path: `manifest.assets.${index}.bytes`,
        code: 'ASSET_TOO_LARGE',
        message: `asset '${asset.id}' is ${bytes.length} bytes; the ${asset.kind} limit is ${limit} bytes`,
      });
      failed = true;
    } else if (bytes.length !== asset.bytes) {
      issues.push({
        path: `manifest.assets.${index}.bytes`,
        code: 'ASSET_BYTES_MISMATCH',
        message: `asset '${asset.id}' declares ${asset.bytes} bytes but the supplied file is ${bytes.length} bytes`,
      });
      failed = true;
    } else {
      stages.push('bytes_limit');
    }

    // Stage 3 — sha256 content hash must equal the manifest's contentHash.
    if (!failed) {
      sha256 = sha256Hex(bytes);
      if (sha256 !== asset.contentHash) {
        issues.push({
          path: `manifest.assets.${index}.contentHash`,
          code: 'ASSET_HASH_MISMATCH',
          message: `asset '${asset.id}' contentHash mismatch: manifest ${asset.contentHash} vs computed ${sha256}`,
        });
        failed = true;
      } else {
        stages.push('sha256');
      }
    }

    // Stage 4 — malware scan hook (dev stub by default).
    if (!failed && sha256 !== null) {
      try {
        const verdict = await scan({
          assetId: asset.id,
          mime: asset.mime,
          bytes,
          sha256,
        });
        scanner = verdict.scanner;
        if (!verdict.clean) {
          issues.push({
            path: `manifest.assets.${index}.id`,
            code: 'ASSET_SCAN_FAILED',
            message: `asset '${asset.id}' failed the scan (${verdict.scanner})${
              verdict.detail === undefined ? '' : `: ${verdict.detail}`
            }`,
          });
          failed = true;
        } else {
          stages.push('scan');
        }
      } catch (error) {
        issues.push({
          path: `manifest.assets.${index}.id`,
          code: 'ASSET_SCAN_ERROR',
          message: `asset '${asset.id}' scan hook failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        });
        failed = true;
      }
    }

    // Stage 5 — licence state: every asset must be labelled before it can be accepted.
    if (!failed) {
      if (asset.licence === undefined) {
        issues.push({
          path: `manifest.assets.${index}.licence`,
          code: 'ASSET_LICENCE_MISSING',
          message: `asset '${asset.id}' has no licence state (licence_clean | third_party_authorised | own required; OD-35, L-6)`,
        });
        failed = true;
      } else {
        stages.push('licence');
      }
    }

    if (failed || staged === null || sha256 === null || asset.licence === undefined) {
      quarantine.release(staged?.quarantineId ?? '');
      traces.push({ assetId: asset.id, stages, sha256, scanner });
      continue;
    }

    // Stage 6 — manifest row in the template package (content-addressed fields + licence).
    stages.push('manifest_row');
    manifestAssets.push(asset);

    // Stage 7 — DB-side contract rows (`template_assets` + `licenses`).
    const licenseId = licenceKeyFor(asset.licence);
    if (!licencesByKey.has(licenseId)) {
      licencesByKey.set(licenseId, licenceRow(licenseId, asset.licence));
    }
    const storageKey = assetStorageKey(sha256);
    templateAssets.push({
      templateId: pkg.manifest.id,
      templateVersion: pkg.manifest.version,
      assetId: asset.id,
      kind: ASSET_KIND_TO_DB_KIND[asset.kind],
      storageKey,
      contentHash: sha256,
      bytes: bytes.length,
      mime: asset.mime,
      licenseId,
      clearanceState: asset.licence.state,
    });
    stages.push('db_contract');
    pendingCommits.push({ quarantineId: staged.quarantineId, storageKey });
    traces.push({ assetId: asset.id, stages, sha256, scanner });
  }

  if (totalBytes > limits.totalBytes) {
    issues.push({
      path: 'files',
      code: 'PACKAGE_TOO_LARGE',
      message: `package asset bytes ${totalBytes} exceed the total limit ${limits.totalBytes}`,
    });
  }

  if (issues.length > 0) {
    // Refused package: nothing leaves quarantine.
    for (const pending of pendingCommits) quarantine.release(pending.quarantineId);
    for (const id of quarantine.pending) quarantine.release(id);
    return {
      ok: false,
      issues,
      traces,
      quarantine: {
        committed: quarantine.committed.map((entry) => entry.storageKey),
        released: [...quarantine.released],
      },
    };
  }

  for (const pending of pendingCommits) quarantine.commit(pending.quarantineId, pending.storageKey);
  return {
    ok: true,
    value: {
      templateId: pkg.manifest.id,
      templateVersion: pkg.manifest.version,
      manifestAssets,
      templateAssets,
      licenses: [...licencesByKey.values()],
      traces,
      quarantine: {
        committed: quarantine.committed.map((entry) => entry.storageKey),
        released: [...quarantine.released],
      },
      limits,
    },
  };
}
