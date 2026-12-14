// Pure mapping helpers for the guest-shell spike (ADR-002 Amendment 5 / P5-02).
//
// The whole point of this module is that the ONLY cache key the Worker may use is a
// function of the slug, the published invitation version and the locale -- never of
// the guest token. Keeping these functions pure lets the test suite prove that
// property directly, and lets the Worker's cache path be reviewed in one place.

export const TOKEN_LENGTH = 22;
export const TOKEN_RE = /^[0-9A-Za-z]{22}$/;
// Host-chosen decorative slug (ADR-002 Amendment 4): lowercase, digits, hyphens.
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
// Reserved words may not be event slugs (ADR-002 Amendment 4): /i/{token} is the
// short alias and its own route, so it must never be read as slug "i".
export const RESERVED_SLUGS = Object.freeze([
  "i", "e", "api", "privacy", "report", "assets", "static", "_next",
]);
// The launch languages of FRONTEND_ARCHITECTURE.md §6. The shell is rendered once
// per invitation_version AND locale, so the locale is part of the canonical URL.
export const LAUNCH_LANGS = Object.freeze(["en", "hi", "mr", "gu", "bn", "ta", "te"]);

export function parseGuestPath(pathname) {
  const parts = pathname.split("/");
  if (parts.length !== 3 || parts[0] !== "") return { ok: false, reason: "shape" };
  const slug = parts[1];
  const token = parts[2];
  if (!SLUG_RE.test(slug)) return { ok: false, reason: "slug" };
  if (RESERVED_SLUGS.includes(slug)) return { ok: false, reason: "reserved" };
  if (!TOKEN_RE.test(token)) return { ok: false, reason: "token" };
  return { ok: true, slug, token };
}

export function normalizeLang(raw) {
  if (raw === null || raw === undefined || raw === "") return "en";
  return LAUNCH_LANGS.includes(raw) ? raw : null;
}

export function isVersion(value) {
  return typeof value === "string" && /^[1-9][0-9]{0,8}$/.test(value);
}

// The canonical, guest-agnostic shell path the origin serves.
export function shellPath(slug, version, lang) {
  return `/_shell/${slug}/v${version}?lang=${lang}`;
}

// The URL actually fetched from the origin. Kept separate from the cache key so a
// hosting change (R-3) cannot silently invalidate or poison the edge cache.
export function shellUrl(origin, slug, version, lang) {
  return new URL(shellPath(slug, version, lang), origin).toString();
}

// The cache key. It is built from the shell coordinates only; there is no parameter
// for a token, and a caller that hands in anything but a /_shell/ URL gets a throw.
export function cacheKeyUrl(slug, version, lang) {
  return `https://shell.invalid/_shell/${slug}/v${version}?lang=${lang}`;
}

export function cacheKeyFor(canonicalShellUrl) {
  const url = new URL(canonicalShellUrl);
  if (!url.pathname.startsWith("/_shell/")) {
    throw new TypeError("cache key must be a /_shell/ URL");
  }
  if (url.searchParams.has("token")) {
    throw new TypeError("cache key must not carry a token");
  }
  return new Request(url.toString(), { method: "GET" });
}
