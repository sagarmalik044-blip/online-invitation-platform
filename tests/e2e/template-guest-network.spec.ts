import { expect, test } from '@playwright/test';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  composeGuestView,
  renderInvitationDocument,
} from '../../packages/template-runtime/src/index.ts';
import { loadFixture } from '../../packages/template-runtime/src/testing.ts';

/**
 * Network-capture test (TPL-ENGINE-4; ADR-003 Amendment 1; FR-REN-09):
 * an unticked ceremony's data AND assets never reach the browser payload.
 *
 * A real local HTTP server serves the SSR invitation document, the composed guest-view
 * payload (what `GET /v1/guest-view/{token}` returns) and the per-hash asset route. A real
 * browser page fetches the payload and then every asset listed in `payload.assets` — the
 * exact data flow the guest client uses. Every request is captured from the browser
 * network log and asserted: only common assets + the assets of ticked ceremony kinds are
 * requested; the unticked ceremonies' names, venues, dates, dress codes, asset ids and
 * asset content hashes appear in no response body and in no request URL.
 */

type Fixture = ReturnType<typeof loadFixture>;

function assetHashFor(fixture: Fixture, assetId: string): string {
  const asset = fixture.template.manifest.assets.find((candidate) => candidate.id === assetId);
  if (asset === undefined) throw new Error(`fixture asset '${assetId}' is missing`);
  return asset.contentHash;
}

test('network capture: unticked ceremony data and assets never reach the browser payload', async ({
  page,
  request,
}) => {
  const fixture = loadFixture();
  const { template, content, guests } = fixture;
  const assetHits: string[] = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const parts = url.pathname.split('/').filter(Boolean);
    const [route, key] = parts;

    if (route === 'invite' && key !== undefined) {
      const guest = guests[key];
      if (guest === undefined) {
        res.writeHead(404).end('unknown guest');
        return;
      }
      const html = renderInvitationDocument({ template, content, guest });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
      return;
    }

    if (route === 'payload' && key !== undefined) {
      const guest = guests[key];
      if (guest === undefined) {
        res.writeHead(404).end('unknown guest');
        return;
      }
      const payload = composeGuestView({ template, content, guest });
      res
        .writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        .end(JSON.stringify(payload));
      return;
    }

    if (route === 'assets' && key !== undefined) {
      assetHits.push(key);
      res.writeHead(200, { 'content-type': 'image/webp' }).end(Buffer.from(`synthetic:${key}`));
      return;
    }

    if (route === 'runtime' && key !== undefined) {
      // The smallest possible guest client: fetch the guest-view payload, then fetch each
      // asset in `payload.assets` — nothing else. Nothing is hard-coded per guest.
      const html =
        '<!doctype html><html><head><meta charset="utf-8"><title>guest runtime</title></head><body>' +
        `<script>fetch('/payload/${key}').then(function (r) { return r.json(); }).then(async function (p) {` +
        'for (var i = 0; i < p.assets.length; i += 1) { await fetch("/assets/" + p.assets[i].contentHash); }' +
        'window.__done = true; }).catch(function (e) { window.__error = String(e); });</script>' +
        '</body></html>';
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
      return;
    }

    res.writeHead(404).end('not found');
  });

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    const ticked = 'guestTickedSangeetWedding'; // ticks: sangeet, wedding
    const allowedHashes = [
      assetHashFor(fixture, 'fixture-gallery-1'),
      assetHashFor(fixture, 'fixture-gallery-2'),
      assetHashFor(fixture, 'fixture-sangeet-image'),
      assetHashFor(fixture, 'fixture-wedding-image'),
    ];
    const unticked = [
      { id: 'fixture-haldi-image', hash: assetHashFor(fixture, 'fixture-haldi-image') },
      { id: 'fixture-reception-image', hash: assetHashFor(fixture, 'fixture-reception-image') },
    ];
    const untickedData = [
      'Haldi',
      'Reception',
      'Fixture Courtyard',
      'Fixture Terrace',
      'Yellow',
      'Formal',
      '2026-12-16T10:00',
      '2026-12-19T20:00',
    ];

    // --- the SSR document and the guest-view JSON payload -----------------------------
    const htmlText = await (await request.get(`${base}/invite/${ticked}`)).text();
    const payloadResponse = await request.get(`${base}/payload/${ticked}`);
    expect(payloadResponse.ok()).toBe(true);
    const payloadText = await payloadResponse.text();
    const payload = JSON.parse(payloadText) as {
      functions: Array<{ id: string }>;
      assets: Array<{ id: string; contentHash: string }>;
    };

    expect(payload.functions.map((fn) => fn.id)).toEqual(['sangeet', 'wedding']);
    expect(payload.assets.map((asset) => asset.id)).toEqual([
      'fixture-gallery-1',
      'fixture-gallery-2',
      'fixture-sangeet-image',
      'fixture-wedding-image',
    ]);

    for (const marker of untickedData) {
      expect(payloadText, `payload: ${marker}`).not.toContain(marker);
      expect(htmlText, `html: ${marker}`).not.toContain(marker);
    }
    for (const entry of unticked) {
      expect(payloadText, `payload asset id ${entry.id}`).not.toContain(entry.id);
      expect(payloadText, `payload asset hash ${entry.id}`).not.toContain(entry.hash);
      expect(htmlText, `html asset hash ${entry.id}`).not.toContain(entry.hash);
    }

    // --- real browser network capture -------------------------------------------------
    const browserRequests: string[] = [];
    const onRequest = (url: string): void => {
      browserRequests.push(url);
    };
    page.on('request', (req) => onRequest(req.url()));
    assetHits.length = 0;

    await page.goto(`${base}/runtime/${ticked}`, { waitUntil: 'load' });
    await page.waitForFunction('window.__done === true || window.__error !== undefined');
    const errorText = await page.evaluate('window.__error ?? null');
    expect(errorText).toBeNull();

    const assetRequests = browserRequests.filter((url) => url.includes('/assets/'));
    const requestedHashes = assetRequests.map((url) => url.split('/assets/')[1] ?? '');
    // Non-vacuous: the ticked ceremony assets and the common assets were really fetched.
    expect(requestedHashes.sort()).toEqual([...allowedHashes].sort());
    expect(assetHits.sort()).toEqual([...allowedHashes].sort());
    for (const entry of unticked) {
      expect(browserRequests.join('\n'), `request for ${entry.id}`).not.toContain(entry.hash);
      expect(assetHits, `server hit for ${entry.id}`).not.toContain(entry.hash);
    }
    expect(browserRequests.join('\n')).not.toContain('/assets/fixture-haldi-image');

    // --- zero ticks: only the common assets, no ceremony asset at all ------------------
    browserRequests.length = 0;
    assetHits.length = 0;
    await page.goto(`${base}/runtime/guestZeroTicks`, { waitUntil: 'load' });
    await page.waitForFunction('window.__done === true || window.__error !== undefined');
    expect(await page.evaluate('window.__error ?? null')).toBeNull();

    const zeroPayload = JSON.parse(
      await (await request.get(`${base}/payload/guestZeroTicks`)).text(),
    ) as { assets: Array<{ id: string }> };
    expect(zeroPayload.assets.map((asset) => asset.id)).toEqual([
      'fixture-gallery-1',
      'fixture-gallery-2',
    ]);
    const zeroHashes = assetHits.slice().sort();
    expect(zeroHashes).toEqual(
      [
        assetHashFor(fixture, 'fixture-gallery-1'),
        assetHashFor(fixture, 'fixture-gallery-2'),
      ].sort(),
    );
    for (const assetId of [
      'fixture-haldi-image',
      'fixture-sangeet-image',
      'fixture-wedding-image',
      'fixture-reception-image',
    ]) {
      expect(zeroHashes, assetId).not.toContain(assetHashFor(fixture, assetId));
    }
  } finally {
    page.removeAllListeners('request');
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
