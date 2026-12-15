import { describe, expect, it } from 'vitest';
import {
  KIND_ADAPTERS,
  kindAdapterFor,
  parseTemplatePackage,
  renderInvitationByKind,
  selectRenderTier,
  type TemplatePackage,
} from './index.ts';
import { loadFixture, loadFixturePackageJson } from './testing.ts';

/**
 * Kind extension points and the device-tier hook (ADR-015; ADR-003; P6-03).
 */

function templateOfKind(kind: 'web2d' | 'web3d' | 'video' | 'pdf'): TemplatePackage {
  const draft = loadFixturePackageJson();
  (draft['manifest'] as Record<string, unknown>)['kind'] = kind;
  const parsed = parseTemplatePackage(draft);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

describe('kind adapters — what exists and what is an extension point only', () => {
  it('declares all four owner-named kinds with their support level', () => {
    expect(Object.keys(KIND_ADAPTERS).sort()).toEqual(['pdf', 'video', 'web2d', 'web3d']);
    expect(kindAdapterFor('web2d').support).toBe('implemented');
    expect(kindAdapterFor('web3d').support).toBe('partial');
    expect(kindAdapterFor('web3d').renderer).toBe('web-invitation');
    for (const kind of ['video', 'pdf'] as const) {
      const adapter = kindAdapterFor(kind);
      expect(adapter.support).toBe('not-implemented');
      expect(adapter.note.length).toBeGreaterThan(0);
    }
    expect(kindAdapterFor('video').produces).toBe('video/mp4');
    expect(kindAdapterFor('pdf').produces).toBe('application/pdf');
  });

  it('renders web2d and web3d (2D fallback) and refuses video/pdf with a named extension point', () => {
    const { content, guests } = loadFixture();
    const guest = guests['guestTickedSangeetWedding']!;

    const web2d = renderInvitationByKind({ template: templateOfKind('web2d'), content, guest });
    expect(web2d.ok).toBe(true);
    if (web2d.ok) {
      expect(web2d.tier).toBe('2d');
      expect(web2d.html).toContain('Fixture Wedding Celebration (test only)');
    }

    const web3d = renderInvitationByKind({ template: templateOfKind('web3d'), content, guest });
    expect(web3d.ok).toBe(true);
    if (web3d.ok) expect(web3d.tier).toBe('2d');

    for (const kind of ['video', 'pdf'] as const) {
      const result = renderInvitationByKind({ template: templateOfKind(kind), content, guest });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('KIND_NOT_IMPLEMENTED');
        expect(result.kind).toBe(kind);
        expect(result.extensionPoint.length).toBeGreaterThan(10);
      }
    }
  });
});

describe('selectRenderTier — 2D fallback and device-tier hooks (ADR-015)', () => {
  it('a web2d template never climbs above 2d and honours reduced motion', () => {
    expect(selectRenderTier('web2d')).toBe('2d');
    expect(selectRenderTier('web2d', { requestedTier: '3d-high', webglAvailable: true })).toBe(
      '2d',
    );
    expect(selectRenderTier('web2d', { reducedMotion: true })).toBe('static');
    expect(selectRenderTier('web2d', { requestedTier: 'static' })).toBe('static');
  });

  it('a web3d template stays on 2d unless the capability check passes', () => {
    expect(selectRenderTier('web3d')).toBe('2d');
    expect(selectRenderTier('web3d', { webglAvailable: false })).toBe('2d');
    expect(selectRenderTier('web3d', { webglAvailable: false, requestedTier: '3d-high' })).toBe(
      '2d',
    );
    expect(selectRenderTier('web3d', { webglAvailable: true })).toBe('3d-low');
    expect(selectRenderTier('web3d', { webglAvailable: true, requestedTier: '3d-high' })).toBe(
      '3d-high',
    );
  });

  it('in-app browsers, reduced motion and Save-Data style fallbacks drop to 2d/static', () => {
    expect(
      selectRenderTier('web3d', {
        webglAvailable: true,
        inAppBrowser: true,
        requestedTier: '3d-high',
      }),
    ).toBe('2d');
    expect(selectRenderTier('web3d', { webglAvailable: true, reducedMotion: true })).toBe('static');
  });

  it('renderInvitationByKind passes the selected tier through to the payload', () => {
    const { content, guests } = loadFixture();
    const guest = guests['guestTickedSangeetWedding']!;
    const result = renderInvitationByKind(
      { template: templateOfKind('web3d'), content, guest },
      { webglAvailable: true, requestedTier: '3d-high' },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tier).toBe('3d-high');
      expect(result.html).toContain('data-tier="3d-high"');
    }

    const reduced = renderInvitationByKind(
      { template: templateOfKind('web2d'), content, guest },
      { reducedMotion: true },
    );
    if (reduced.ok) expect(reduced.html).toContain('data-tier="static"');
  });
});
