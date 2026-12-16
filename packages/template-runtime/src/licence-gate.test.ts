import { describe, expect, it } from 'vitest';
import {
  createLicenceGateHook,
  evaluateLicenceGate,
  LICENCE_GATE_MODES,
  LICENCE_GATE_RULES,
  parseTemplatePackage,
  type TemplatePackage,
} from './index.ts';
import { loadFixture } from './testing.ts';
import { loadFixturePackageJson } from './testing.ts';

/**
 * Licence gate tests (TPL-ENGINE-5; OD-35; OD-29; L-6; FR-REN-12): unlabelled assets and
 * third-party owner-authorised rows block `public_launch`; the local/prototype mode allows
 * them only with the "not licence-clean" note; expired licences block in every mode.
 */

type Json = Record<string, unknown>;

const AS_OF = '2026-12-15';

function fixtureTemplate(): TemplatePackage {
  return loadFixture().template;
}

function templateWithAssetMutation(
  mutate: (licence: Json | undefined, asset: Json) => void,
): TemplatePackage {
  const draft = loadFixturePackageJson();
  const manifest = draft['manifest'] as Json;
  const assets = manifest['assets'] as Json[];
  const first = assets[0]!;
  mutate(first['licence'] as Json | undefined, first);
  const parsed = parseTemplatePackage(draft);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

const THIRD_PARTY_LICENCE: Json = {
  state: 'third_party_authorised',
  source: 'third-party reference artwork (fixture test, no file)',
  allowedUse: 'third-party · owner-authorised (OD-35) · not licence-clean — local prototype only',
};

describe('licence gate — environment modes as data', () => {
  it('public_launch allows only own and licence_clean; local_prototype also allows third-party', () => {
    expect(LICENCE_GATE_MODES).toEqual(['local_prototype', 'public_launch']);
    expect(LICENCE_GATE_RULES.public_launch.allowedStates).toEqual(['own', 'licence_clean']);
    expect(LICENCE_GATE_RULES.local_prototype.allowedStates).toContain('third_party_authorised');
    expect(LICENCE_GATE_RULES.public_launch.description).toContain('ART-2');
  });

  it('passes the fixture package (own assets) in both modes with no findings', () => {
    for (const mode of LICENCE_GATE_MODES) {
      const result = evaluateLicenceGate({ template: fixtureTemplate(), mode, asOf: AS_OF });
      expect(result.ok, mode).toBe(true);
      expect(result.mode).toBe(mode);
      expect(result.asOf).toBe(AS_OF);
      expect(result.checkedAssets).toBe(6);
      expect(result.findings).toEqual([]);
    }
  });
});

describe('licence gate — third-party owner-authorised rows (OD-35 / OD-29)', () => {
  it('local_prototype allows a labelled third-party row and records the not-licence-clean note', () => {
    const template = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'third_party_authorised';
      licence['source'] = 'third-party reference artwork (fixture test)';
      licence['allowedUse'] = THIRD_PARTY_LICENCE['allowedUse'];
    });
    const result = evaluateLicenceGate({ template, mode: 'local_prototype', asOf: AS_OF });
    expect(result.ok).toBe(true);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      assetId: 'fixture-gallery-1',
      code: 'LICENCE_THIRD_PARTY_LOCAL_ONLY',
      severity: 'INFO',
      state: 'third_party_authorised',
    });
    expect(result.findings[0]?.message).toContain('not licence-clean');
  });

  it('public_launch refuses the same third-party row and names the asset', () => {
    const template = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'third_party_authorised';
      licence['source'] = 'third-party reference artwork (fixture test)';
      licence['allowedUse'] = THIRD_PARTY_LICENCE['allowedUse'];
    });
    const result = evaluateLicenceGate({ template, mode: 'public_launch', asOf: AS_OF });
    expect(result.ok).toBe(false);
    const blocker = result.findings.find((finding) => finding.severity === 'BLOCKER');
    expect(blocker).toMatchObject({
      assetId: 'fixture-gallery-1',
      code: 'LICENCE_STATE_NOT_ALLOWED',
      state: 'third_party_authorised',
    });
    expect(blocker?.message).toContain('fixture-gallery-1');
    expect(blocker?.message).toContain('public_launch');
    expect(blocker?.message).toContain('not licence-clean');
  });

  it('refuses a third_party_authorised row whose allowedUse lacks the not-licence-clean note', () => {
    const template = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'third_party_authorised';
      licence['source'] = 'third-party reference artwork (fixture test)';
      licence['allowedUse'] = 'third-party · owner-authorised · not licence-clean · local only';
    });
    // The package contract refuses this at parse (see asset-intake.test.ts); a hand-built
    // package that reaches the gate without the note must still be blocked here.
    const handBuilt = template.manifest.assets[0]!.licence as { allowedUse: string };
    handBuilt.allowedUse = 'owner-authorised, local prototype only';
    const result = evaluateLicenceGate({ template, mode: 'local_prototype', asOf: AS_OF });
    expect(result.ok).toBe(false);
    expect(result.findings.map((finding) => finding.code)).toEqual([
      'LICENCE_NOT_CLEAN_NOTE_MISSING',
    ]);
    expect(result.findings[0]?.severity).toBe('BLOCKER');
    expect(result.findings[0]?.message).toContain('fixture-gallery-1');
  });
});

describe('licence gate — unlabelled, missing terms and expiration', () => {
  it('fails on an unlabelled asset in both modes and names it', () => {
    const template = templateWithAssetMutation((_licence, asset) => {
      delete asset['licence'];
    });
    for (const mode of LICENCE_GATE_MODES) {
      const result = evaluateLicenceGate({ template, mode, asOf: AS_OF });
      expect(result.ok, mode).toBe(false);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0]).toMatchObject({
        assetId: 'fixture-gallery-1',
        code: 'LICENCE_UNLABELLED',
        severity: 'BLOCKER',
        state: null,
      });
      expect(result.findings[0]?.message).toContain('fixture-gallery-1');
    }
  });

  it('fails on a licence_clean row without a termsUrl (hand-built package defence)', () => {
    const template = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'licence_clean';
      licence['termsUrl'] = 'https://example.com/licence';
    });
    // Parse succeeds (termsUrl present), then remove it on the object to exercise the gate.
    const first = template.manifest.assets[0]!.licence as { termsUrl?: string };
    delete first.termsUrl;
    const result = evaluateLicenceGate({ template, mode: 'public_launch', asOf: AS_OF });
    expect(result.ok).toBe(false);
    expect(result.findings.map((finding) => finding.code)).toEqual(['LICENCE_TERMS_MISSING']);
    expect(result.findings[0]?.assetId).toBe('fixture-gallery-1');
  });

  it('fails an expired licence in both modes, and passes a licence that has not expired', () => {
    const expired = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'licence_clean';
      licence['termsUrl'] = 'https://example.com/licence';
      licence['expiresAt'] = '2026-12-14';
    });
    for (const mode of LICENCE_GATE_MODES) {
      const result = evaluateLicenceGate({ template: expired, mode, asOf: AS_OF });
      expect(result.ok, mode).toBe(false);
      expect(result.findings.map((finding) => finding.code)).toEqual(['LICENCE_EXPIRED']);
      expect(result.findings[0]?.message).toContain('2026-12-14');
      expect(result.findings[0]?.message).toContain(AS_OF);
    }

    const valid = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'licence_clean';
      licence['termsUrl'] = 'https://example.com/licence';
      licence['expiresAt'] = '2026-12-31';
    });
    expect(evaluateLicenceGate({ template: valid, mode: 'public_launch', asOf: AS_OF }).ok).toBe(
      true,
    );
    // The same licence is expired the day after its expiry date.
    expect(
      evaluateLicenceGate({ template: valid, mode: 'public_launch', asOf: '2027-01-01' }).ok,
    ).toBe(false);
  });

  it('rejects a malformed asOf instead of reading a clock', () => {
    expect(() =>
      evaluateLicenceGate({
        template: fixtureTemplate(),
        mode: 'public_launch',
        asOf: '15/12/2026',
      }),
    ).toThrow(TypeError);
  });
});

describe('publish-gate hook', () => {
  it('createLicenceGateHook returns the same result as the direct evaluation', () => {
    const template = templateWithAssetMutation((licence) => {
      if (licence === undefined) throw new Error('fixture asset has no licence');
      licence['state'] = 'third_party_authorised';
      licence['source'] = 'third-party reference artwork (fixture test)';
      licence['allowedUse'] = THIRD_PARTY_LICENCE['allowedUse'];
    });
    const publicHook = createLicenceGateHook({ mode: 'public_launch', asOf: AS_OF });
    const localHook = createLicenceGateHook({ mode: 'local_prototype', asOf: AS_OF });

    expect(publicHook(template)).toEqual(
      evaluateLicenceGate({ template, mode: 'public_launch', asOf: AS_OF }),
    );
    expect(publicHook(template).ok).toBe(false);
    expect(localHook(template).ok).toBe(true);
    expect(localHook(fixtureTemplate()).ok).toBe(true);
  });
});
