import test from "node:test";
import assert from "node:assert/strict";
import {
  cacheKeyFor,
  cacheKeyUrl,
  isVersion,
  LAUNCH_LANGS,
  normalizeLang,
  parseGuestPath,
  shellPath,
  shellUrl,
} from "../src/shell.mjs";

const TOKEN = "A1b2C3d4E5f6G7h8I9j0K1"; // gitleaks:allow — fabricated 22-char fixture token, not a credential

test("parseGuestPath accepts the canonical guest path", () => {
  assert.deepEqual(parseGuestPath(`/aarav-weds-meher/${TOKEN}`), {
    ok: true,
    slug: "aarav-weds-meher",
    token: TOKEN,
  });
});

test("parseGuestPath rejects wrong shapes, unsafe characters and reserved slugs", () => {
  assert.equal(parseGuestPath(`/aarav-weds-meher/${TOKEN}/rsvp`).reason, "shape");
  assert.equal(parseGuestPath(`/i/${TOKEN}`).reason, "reserved"); // short alias is a different route
  assert.equal(parseGuestPath(`/api/${TOKEN}`).reason, "reserved");
  assert.equal(parseGuestPath(`/aarav-weds-meher/${TOKEN.slice(0, 21)}`).reason, "token");
  assert.equal(parseGuestPath(`/aarav-weds-meher/${TOKEN}x`).reason, "token");
  assert.equal(parseGuestPath(`/aarav-weds-meher/${TOKEN.slice(0, 21)}!`).reason, "token");
  assert.equal(parseGuestPath(`/Aarav_Weds/${TOKEN}`).reason, "slug");
  assert.equal(parseGuestPath(`/-bad/${TOKEN}`).reason, "slug");
});

test("normalizeLang defaults to en and refuses a non-launch locale", () => {
  assert.equal(normalizeLang(null), "en");
  assert.equal(normalizeLang(""), "en");
  for (const lang of LAUNCH_LANGS) assert.equal(normalizeLang(lang), lang);
  assert.equal(normalizeLang("xx"), null);
  assert.equal(normalizeLang("EN"), null);
});

test("isVersion accepts only a positive integer string from KV", () => {
  assert.equal(isVersion("3"), true);
  assert.equal(isVersion("123456789"), true);
  assert.equal(isVersion("0"), false);
  assert.equal(isVersion("03"), false);
  assert.equal(isVersion("3a"), false);
  assert.equal(isVersion(""), false);
  assert.equal(isVersion(null), false);
  assert.equal(isVersion(3), false);
});

test("shellPath and shellUrl carry slug, version and locale -- never a token", () => {
  assert.equal(shellPath("aarav-weds-meher", "3", "hi"), "/_shell/aarav-weds-meher/v3?lang=hi");
  assert.equal(
    shellUrl("http://127.0.0.1:8899", "aarav-weds-meher", "3", "hi"),
    "http://127.0.0.1:8899/_shell/aarav-weds-meher/v3?lang=hi",
  );
});

test("the cache key is identical for every token of the same slug/version/locale", () => {
  const keyA = cacheKeyFor(cacheKeyUrl("aarav-weds-meher", "3", "en"));
  const keyB = cacheKeyFor(cacheKeyUrl("aarav-weds-meher", "3", "en"));
  assert.equal(keyA.url, keyB.url);
  assert.equal(keyA.method, "GET");
  assert.equal(keyA.url, "https://shell.invalid/_shell/aarav-weds-meher/v3?lang=en");
  assert.ok(!keyA.url.includes(TOKEN));
});

test("the cache key refuses a guest URL or anything carrying a token", () => {
  assert.throws(() => cacheKeyFor(`https://invite.invitationhub.test/aarav-weds-meher/${TOKEN}`), TypeError);
  assert.throws(() => cacheKeyFor(`https://shell.invalid/_shell/aarav-weds-meher/v3?lang=en&token=${TOKEN}`), TypeError);
});
