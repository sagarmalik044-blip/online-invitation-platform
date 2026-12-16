import { describe, expect, it } from 'vitest';
import {
  ASSET_INTAKE_STAGES,
  assetStorageKey,
  createMemoryQuarantine,
  DEFAULT_ASSET_INTAKE_LIMITS,
  devScanStub,
  intakeTemplateAssets,
  licenceKeyFor,
  parseTemplatePackage,
  sha256Hex,
  type AssetIntakeFile,
  type AssetIntakeLimits,
  type AssetScanHook,
} from './index.ts';
import { loadFixturePackageJson } from './testing.ts';

/**
 * Asset intake pipeline tests (TPL-ENGINE-5; FR-REN-12; OD-35/OD-29): the fixed stage order
 * quarantine -> bytes limit -> sha256 -> scan hook -> licence state -> manifest row ->
 * db contract, the negative paths (oversize, sha mismatch, bytes mismatch, scan failure,
 * missing licence), and the quarantine rule that nothing leaves staging for a refused package.
 */

type Json = Record<string, unknown>;

const encoder = new TextEncoder();

function bytesOf(text: string): Uint8Array {
  return encoder.encode(text);
}

interface TestAssetSpec {
  readonly id: string;
  readonly kind: string;
  readonly text: string;
  readonly mime?: string;
  /** `undefined` = default own licence; `null` = deliberately no licence state. */
  readonly licence?: Json | null;
  readonly manifestBytes?: number;
  readonly manifestHash?: string;
  readonly ceremonyKind?: string;
}

const OWN_LICENCE: Json = {
  state: 'own',
  source: 'fixture synthetic bytes (test only; no artwork)',
  allowedUse: 'Synthetic test bytes only - no artwork exists (fixture test).',
};

function packageWithAssets(specs: readonly TestAssetSpec[]): {
  pkg: unknown;
  files: AssetIntakeFile[];
  hashes: Record<string, string>;
} {
  const draft = loadFixturePackageJson();
  const manifest = draft['manifest'] as Json;
  const assets: Json[] = [];
  const files: AssetIntakeFile[] = [];
  const hashes: Record<string, string> = {};
  for (const spec of specs) {
    const bytes = bytesOf(spec.text);
    const hash = sha256Hex(bytes);
    hashes[spec.id] = hash;
    const asset: Json = {
      id: spec.id,
      kind: spec.kind,
      contentHash: spec.manifestHash ?? hash,
      mime: spec.mime ?? 'image/webp',
      bytes: spec.manifestBytes ?? bytes.length,
    };
    if (spec.ceremonyKind !== undefined) asset['ceremonyKind'] = spec.ceremonyKind;
    if (spec.licence === undefined) asset['licence'] = { ...OWN_LICENCE };
    else if (spec.licence !== null) asset['licence'] = spec.licence;
    assets.push(asset);
    files.push({ assetId: spec.id, bytes });
  }
  manifest['assets'] = assets;
  return { pkg: draft, files, hashes };
}

function codes(result: Awaited<ReturnType<typeof intakeTemplateAssets>>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

function paths(result: Awaited<ReturnType<typeof intakeTemplateAssets>>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.path);
}

describe('asset intake pipeline — happy path and contract shapes', () => {
  it('runs every stage in order and produces manifest rows + template_assets/licenses rows', async () => {
    const { pkg, files, hashes } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'synthetic image bytes' },
      {
        id: 'intake-font',
        kind: 'font',
        text: 'synthetic font bytes',
        mime: 'font/woff2',
        licence: {
          state: 'licence_clean',
          source: 'Fixture Font Project (OFL 1.1)',
          termsUrl: 'https://openfontlicense.org/',
          allowedUse: 'OFL 1.1 - embedding and web use',
          attribution: 'Fixture Font Authors',
        },
      },
    ]);
    const scans: string[] = [];
    const scan: AssetScanHook = (request) => {
      scans.push(`${request.assetId}:${request.sha256 === sha256Hex(request.bytes)}`);
      return { clean: true, scanner: 'test-scanner' };
    };

    const result = await intakeTemplateAssets({ package: pkg, files, scan });
    expect(result.ok, result.ok ? '' : JSON.stringify(result.issues)).toBe(true);
    if (!result.ok) return;

    const value = result.value;
    expect(value.templateId).toBe('fixture-web2d');
    expect(value.templateVersion).toBe('1.0.0');
    expect(value.manifestAssets.map((asset) => asset.id)).toEqual(['intake-image', 'intake-font']);
    expect(value.manifestAssets.every((asset) => asset.licence !== undefined)).toBe(true);
    expect(value.templateAssets).toHaveLength(2);

    const image = value.templateAssets[0];
    expect(image).toMatchObject({
      templateId: 'fixture-web2d',
      templateVersion: '1.0.0',
      assetId: 'intake-image',
      kind: 'IMAGE',
      storageKey: `assets/sha256/${hashes['intake-image']}`,
      contentHash: hashes['intake-image'],
      bytes: bytesOf('synthetic image bytes').length,
      mime: 'image/webp',
      clearanceState: 'own',
    });
    expect(image?.licenseId).toMatch(/^lic_[0-9a-f]{64}$/);

    const font = value.templateAssets[1];
    expect(font).toMatchObject({
      assetId: 'intake-font',
      kind: 'FONT',
      mime: 'font/woff2',
      clearanceState: 'licence_clean',
    });
    expect(font?.licenseId).toBe(licenceKeyFor(value.manifestAssets[1]!.licence!));

    expect(value.licenses).toHaveLength(2);
    expect(value.licenses[0]).toMatchObject({
      licenseId: image?.licenseId,
      clearanceState: 'own',
      source: OWN_LICENCE['source'],
      termsUrl: null,
      attribution: null,
      expiresAt: null,
    });
    expect(value.licenses[1]).toMatchObject({
      licenseId: font?.licenseId,
      clearanceState: 'licence_clean',
      source: 'Fixture Font Project (OFL 1.1)',
      termsUrl: 'https://openfontlicense.org/',
      attribution: 'Fixture Font Authors',
      expiresAt: null,
    });

    for (const trace of value.traces) {
      expect(trace.stages).toEqual([...ASSET_INTAKE_STAGES]);
      expect(trace.scanner).toBe('test-scanner');
      expect(trace.sha256).toBe(hashes[trace.assetId]);
    }
    expect(scans).toHaveLength(2);
    expect(value.quarantine.committed).toEqual([
      `assets/sha256/${hashes['intake-image']}`,
      `assets/sha256/${hashes['intake-font']}`,
    ]);
    expect(value.quarantine.released).toEqual([]);
    expect(value.limits).toEqual(DEFAULT_ASSET_INTAKE_LIMITS);
    expect(assetStorageKey('abc')).toBe('assets/sha256/abc');
  });

  it('deduplicates one licence row across assets with identical licence metadata', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image-1', kind: 'image', text: 'first image bytes' },
      { id: 'intake-image-2', kind: 'image', text: 'second image bytes' },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.templateAssets).toHaveLength(2);
    expect(result.value.licenses).toHaveLength(1);
    expect(result.value.templateAssets[0]?.licenseId).toBe(
      result.value.templateAssets[1]?.licenseId,
    );
  });

  it('carries ceremonyKind through the manifest row and the trace order is deterministic', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-haldi', kind: 'image', text: 'haldi bytes', ceremonyKind: 'haldi' },
    ]);
    const first = await intakeTemplateAssets({ package: pkg, files });
    const second = await intakeTemplateAssets({ package: pkg, files });
    expect(first).toEqual(second);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.manifestAssets[0]?.ceremonyKind).toBe('haldi');
  });

  it('uses the dev scan stub by default and records that it was a stub', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'stub bytes' },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.traces[0]?.scanner).toBe('dev-stub');
    const verdict = await devScanStub({
      assetId: 'x',
      mime: 'image/webp',
      bytes: bytesOf('x'),
      sha256: sha256Hex(bytesOf('x')),
    });
    expect(verdict.clean).toBe(true);
    expect(verdict.scanner).toBe('dev-stub');
    expect(verdict.detail).toContain('not scanned');
  });
});

describe('asset intake pipeline — refusals (each negative case)', () => {
  it('refuses an oversize asset at the bytes-limit stage, before sha256 and scan', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: '0123456789abcdef' },
    ]);
    const limits: AssetIntakeLimits = {
      perKindBytes: { ...DEFAULT_ASSET_INTAKE_LIMITS.perKindBytes, image: 8 },
      totalBytes: DEFAULT_ASSET_INTAKE_LIMITS.totalBytes,
    };
    let scanned = 0;
    const result = await intakeTemplateAssets({
      package: pkg,
      files,
      limits,
      scan: () => {
        scanned += 1;
        return { clean: true, scanner: 'never' };
      },
    });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_TOO_LARGE');
    expect(paths(result)).toContain('manifest.assets.0.bytes');
    if (result.ok) return;
    expect(scanned).toBe(0);
    expect(result.traces[0]?.stages).toEqual(['quarantine']);
    expect(result.traces[0]?.sha256).toBeNull();
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(1);
  });

  it('honours a limits override as config data (same bytes pass the default limits)', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: '0123456789abcdef' },
    ]);
    const withDefaults = await intakeTemplateAssets({ package: pkg, files });
    expect(withDefaults.ok).toBe(true);

    const withTightFontLimit = await intakeTemplateAssets({
      package: pkg,
      files,
      limits: {
        perKindBytes: { ...DEFAULT_ASSET_INTAKE_LIMITS.perKindBytes, font: 4 },
        totalBytes: DEFAULT_ASSET_INTAKE_LIMITS.totalBytes,
      },
    });
    // image limit unchanged -> still passes; this proves the per-kind table is data
    expect(withTightFontLimit.ok).toBe(true);
  });

  it('refuses a sha256 mismatch against the manifest contentHash', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'real bytes', manifestHash: 'a'.repeat(64) },
    ]);
    let scanned = 0;
    const result = await intakeTemplateAssets({
      package: pkg,
      files,
      scan: () => {
        scanned += 1;
        return { clean: true, scanner: 'never' };
      },
    });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_HASH_MISMATCH');
    expect(paths(result)).toContain('manifest.assets.0.contentHash');
    if (result.ok) return;
    expect(scanned).toBe(0);
    expect(result.traces[0]?.stages).toEqual(['quarantine', 'bytes_limit']);
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(1);
  });

  it('refuses a declared byte count that differs from the supplied bytes', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'ten bytes!', manifestBytes: 4 },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_BYTES_MISMATCH');
    expect(paths(result)).toContain('manifest.assets.0.bytes');
  });

  it('refuses an empty file', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: '', manifestBytes: 1 },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_EMPTY');
  });

  it('refuses a package whose asset has no licence state (unlabelled asset)', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'unlabelled bytes', licence: null },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_LICENCE_MISSING');
    expect(paths(result)).toContain('manifest.assets.0.licence');
    if (result.ok) return;
    expect(result.traces[0]?.stages).toEqual(['quarantine', 'bytes_limit', 'sha256', 'scan']);
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(1);
    const issue = result.issues.find((candidate) => candidate.code === 'ASSET_LICENCE_MISSING');
    expect(issue?.message).toContain('intake-image');
    expect(issue?.message).toContain('licence_clean');
  });

  it('refuses an asset the scan hook marks not clean, and records the scanner', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'flagged bytes' },
    ]);
    const scan: AssetScanHook = () => ({
      clean: false,
      scanner: 'test-av',
      detail: 'synthetic test detection',
    });
    const result = await intakeTemplateAssets({ package: pkg, files, scan });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_SCAN_FAILED');
    if (result.ok) return;
    expect(result.traces[0]?.scanner).toBe('test-av');
    expect(result.traces[0]?.stages).toEqual(['quarantine', 'bytes_limit', 'sha256']);
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(1);
    expect(result.issues[0]?.message).toContain('test detection');
  });

  it('reports a throwing scan hook as ASSET_SCAN_ERROR', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image', kind: 'image', text: 'bytes' },
    ]);
    const result = await intakeTemplateAssets({
      package: pkg,
      files,
      scan: () => {
        throw new Error('scanner offline');
      },
    });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('ASSET_SCAN_ERROR');
    expect(result.ok ? '' : result.issues[0]?.message).toContain('scanner offline');
  });

  it('refuses missing, unknown and duplicate asset files', async () => {
    const missing = packageWithAssets([{ id: 'intake-image', kind: 'image', text: 'bytes' }]);
    const missingResult = await intakeTemplateAssets({
      package: missing.pkg,
      files: [],
    });
    expect(codes(missingResult)).toContain('ASSET_FILE_MISSING');
    expect(paths(missingResult)).toContain('manifest.assets.0.id');

    const unknown = packageWithAssets([{ id: 'intake-image', kind: 'image', text: 'bytes' }]);
    const unknownResult = await intakeTemplateAssets({
      package: unknown.pkg,
      files: [...unknown.files, { assetId: 'ghost-asset', bytes: bytesOf('ghost') }],
    });
    expect(codes(unknownResult)).toContain('ASSET_FILE_UNKNOWN');
    expect(paths(unknownResult)).toContain('files.1.assetId');

    const duplicate = packageWithAssets([{ id: 'intake-image', kind: 'image', text: 'bytes' }]);
    const duplicateResult = await intakeTemplateAssets({
      package: duplicate.pkg,
      files: [...duplicate.files, { assetId: 'intake-image', bytes: bytesOf('other') }],
    });
    expect(codes(duplicateResult)).toContain('ASSET_FILE_DUPLICATE');
    expect(paths(duplicateResult)).toContain('files.1.assetId');
  });

  it('refuses the whole package above the total limit and commits nothing', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-image-1', kind: 'image', text: '0123456789' },
      { id: 'intake-image-2', kind: 'image', text: 'abcdefghij' },
    ]);
    const result = await intakeTemplateAssets({
      package: pkg,
      files,
      limits: {
        perKindBytes: DEFAULT_ASSET_INTAKE_LIMITS.perKindBytes,
        totalBytes: 15,
      },
    });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('PACKAGE_TOO_LARGE');
    expect(paths(result)).toContain('files');
    if (result.ok) return;
    // Both assets passed their own stages, yet a refused package commits nothing.
    expect(result.traces.every((trace) => trace.stages.length === ASSET_INTAKE_STAGES.length)).toBe(
      true,
    );
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(2);
  });

  it('reports one failing asset while accepting the other stages without committing it', async () => {
    const { pkg, files } = packageWithAssets([
      { id: 'intake-good', kind: 'image', text: 'good bytes' },
      { id: 'intake-bad', kind: 'image', text: 'bad bytes', licence: null },
    ]);
    const result = await intakeTemplateAssets({ package: pkg, files });
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual(['ASSET_LICENCE_MISSING']);
    if (result.ok) return;
    expect(result.quarantine.committed).toEqual([]);
    expect(result.quarantine.released).toHaveLength(2);
  });
});

describe('licence state in the package contract (TPL-ENGINE-5)', () => {
  function parseWithLicence(licence: Json): ReturnType<typeof parseTemplatePackage> {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['assets'] = [
      {
        id: 'licence-asset',
        kind: 'image',
        contentHash: 'b'.repeat(64),
        mime: 'image/webp',
        bytes: 100,
        licence,
      },
    ];
    return parseTemplatePackage(draft);
  }

  it('accepts own, licence_clean (with termsUrl) and third_party_authorised (with the not-licence-clean note)', () => {
    expect(
      parseWithLicence({ state: 'own', source: 'ART-2 own artwork', allowedUse: 'Our own art' }).ok,
    ).toBe(true);
    expect(
      parseWithLicence({
        state: 'licence_clean',
        source: 'OFL 1.1',
        termsUrl: 'https://openfontlicense.org/',
        allowedUse: 'OFL 1.1 web embedding',
      }).ok,
    ).toBe(true);
    expect(
      parseWithLicence({
        state: 'third_party_authorised',
        source: 'third-party reference artwork',
        allowedUse:
          'third-party - owner-authorised (OD-35) - not licence-clean; local prototype only',
      }).ok,
    ).toBe(true);
  });

  it('rejects licence_clean without a termsUrl, third_party_authorised without the rights note, and an unknown state', () => {
    expect(
      parseWithLicence({ state: 'licence_clean', source: 'OFL 1.1', allowedUse: 'OFL' }).ok,
    ).toBe(false);
    const noNote = parseWithLicence({
      state: 'third_party_authorised',
      source: 'third-party reference artwork',
      allowedUse: 'owner-authorised, local prototype only',
    });
    expect(noNote.ok).toBe(false);
    if (!noNote.ok) {
      expect(noNote.issues.some((issue) => issue.message.includes('not licence-clean'))).toBe(true);
      expect(noNote.issues.some((issue) => issue.path.endsWith('.allowedUse'))).toBe(true);
    }
    expect(parseWithLicence({ state: 'public', source: 'x', allowedUse: 'y' }).ok).toBe(false);
  });

  it('still parses a draft asset with no licence field (the intake and the gate refuse it)', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['assets'] = [
      {
        id: 'draft-asset',
        kind: 'image',
        contentHash: 'c'.repeat(64),
        mime: 'image/webp',
        bytes: 100,
      },
    ];
    expect(parseTemplatePackage(draft).ok).toBe(true);
  });
});

describe('quarantine staging', () => {
  it('keeps staged bytes pending until committed and releases them otherwise', () => {
    const quarantine = createMemoryQuarantine();
    const staged = quarantine.stage('image-a', bytesOf('abc'));
    expect(quarantine.pending).toEqual([staged.quarantineId]);
    quarantine.release(staged.quarantineId);
    expect(quarantine.pending).toEqual([]);
    expect(quarantine.released).toEqual([staged.quarantineId]);

    const second = quarantine.stage('image-b', bytesOf('abc'));
    quarantine.commit(second.quarantineId, 'assets/sha256/abc');
    expect(quarantine.pending).toEqual([]);
    expect(quarantine.committed).toEqual([
      { quarantineId: second.quarantineId, storageKey: 'assets/sha256/abc' },
    ]);
  });
});
