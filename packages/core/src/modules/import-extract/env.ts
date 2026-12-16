/**
 * Narrow environment for the OCR worker process and the external OCR / PDF-rasteriser
 * subprocesses (AUD3-07 #1).
 *
 * The OCR worker is forked with only the variables named in `config.subprocess.envAllowList`
 * — PATH, TEMP/TMP, locale and fontconfig basics — and it forwards the same allow-list to the
 * Tesseract child (plus `OMP_THREAD_LIMIT` from `ocr.ompThreadLimit`); `pdftoppm` receives
 * the allow-list too. The API process environment (DATABASE_URL, AUTH_SECRET, VALKEY_URL, …)
 * is never inherited by or forwarded to any of them. Configuration itself is not read from
 * the environment: paths and settings come from `resolveExtractionConfig()`.
 *
 * NOTE: `pnpm config:check` scans for keyed `process.env` reads only. This helper reads
 * `process.env[key]` with the key taken from config data, so the check reports zero keyed
 * reads in this module — the allow-list in `default-config.json` is the reviewable
 * surface, not a keyed literal.
 */
export function subprocessEnv(allowList: readonly string[]): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of allowList) {
    const value = process.env[key];
    if (typeof value === 'string') env[key] = value;
  }
  return env;
}
