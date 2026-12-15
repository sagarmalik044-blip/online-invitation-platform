# OCR-SPIKE-1 — free OCR engines on synthetic guest lists (card `t_e231ee78`)

**Throwaway research spike. Not product code.** Nothing here is imported by `apps/` or `packages/`; no
root `package.json`, lockfile or workspace file was changed; nothing was committed. The owner's decision
this measures is **OD-34** (`docs/orchestration/OWNER_DECISIONS.md`): no-AI guest extraction first, zero
API cost, accuracy measured on the **required fields only** (name, phone, + persons/count where present),
**98 % gate** before any AI fallback, every number traceable. The write-up is
[`docs/orchestration/OCR-SPIKE-REPORT-2026-12-15.md`](../../../docs/orchestration/OCR-SPIKE-REPORT-2026-12-15.md).

## Layout

```
tests/spikes/ocr/
  samples/           6 synthetic samples (a–f) + <sample>.gt.json ground truth beside each
    a_typed_pdf.pdf            typed PDF with a real text layer (reportlab, Helvetica)
    b_scanned_pdf.pdf          flattened/scanned PDF, image only (Pillow image-PDF, 150 dpi)
    c_printed_photo.jpg        printed-paper "photo": perspective/rotation 3.4°, light gradient, noise
    d_whatsapp.png             WhatsApp-style chat screenshot (3 bubbles, 12 rows, timestamps noise)
    e_hinglish_devanagari.png  Devanagari names + 4 Hinglish rows, rendered with Nirmala UI via Chromium
    f_handwritten.jpg          handwritten-style note (Ink Free font, 1.8° angle, blur/grain) — "the wall"
  scripts/samples/   generator (samples-data.json → PDFs/HTML → Chromium screenshot → photo effect → GT)
  scripts/engines/   run_tesseract.py · run_easyocr.py · run_paddle.py (spike-local venvs)
  scripts/pipeline/  lib.mjs (rules) · pdf_text_layer.mjs · run_metrics.mjs
  evidence/          raw box outputs per engine, metrics.json, logs, sizes, hashes, licences
  engines/           venv-tools · venv-easyocr · venv-paddleocr   (git-ignored)
  tools/             downloads, tessdata_best, easyocr-models, paddle-models (git-ignored)
  DOWNLOADS.md       manifest: source, version, licence, size, sha256, Defender scan
```

Ground truth = the `.gt.json` file beside each sample (names as printed, `phone_e164`, `phone_printed`,
`persons`). **Synthetic only**: names are invented combinations and phone numbers are fictional sequential
numbers `+91 9000000001` … `+91 9000000072`. No real guest list, no PII, no secret.

## Reproduce

```bash
cd tests/spikes/ocr

# 1. samples (already generated; requires venv-tools + spike node_modules)
engines/venv-tools/Scripts/python.exe scripts/samples/gen_docs.py
node scripts/samples/render_html.mjs
engines/venv-tools/Scripts/python.exe scripts/samples/postprocess.py

# 2. PDF text layer (pdfjs) and the OCR-required PDF page
node scripts/pipeline/pdf_text_layer.mjs samples/a_typed_pdf.pdf evidence/raw/pdfjs_text_layer.json
node scripts/pipeline/pdf_text_layer.mjs samples/b_scanned_pdf.pdf evidence/raw/pdfjs_text_layer_b.json
pdftoppm -r 150 -png -singlefile samples/b_scanned_pdf.pdf evidence/pages/b_scanned_pdf

# 3. engines over the 5 image samples (jobs in evidence/jobs.json)
engines/venv-tools/Scripts/python.exe   scripts/engines/run_tesseract.py --jobs evidence/jobs.json --out evidence/raw/tesseract.json
engines/venv-easyocr/Scripts/python.exe scripts/engines/run_easyocr.py  --jobs evidence/jobs.json --out evidence/raw/easyocr.json
engines/venv-paddleocr/Scripts/python.exe scripts/engines/run_paddle.py  --jobs evidence/jobs.json --out evidence/raw/paddleocr.json

# 4. rules pipeline + field-level metrics vs the 98 % gate
node scripts/pipeline/run_metrics.mjs
```

## Pipeline measured (rules, no LLM)

1. **PDF text layer first** (`pdfjs-dist`): extract text items with coordinates. Sample (a) has 410 chars →
   used directly. Sample (b) has 0 chars → rasterise with `pdftoppm -r 150` and fall through to OCR.
2. **OCR fallback**: each engine returns word/line boxes with confidence; normalised to
   `{text, x0, y0, x1, y1, conf}` (`evidence/raw/<engine>.json`).
3. **Row/column geometry**: estimate the row slope from horizontally adjacent boxes (median dy/dx), shear
   y, cluster into lines by vertical proximity, join each line's text left→right. This handles the
   slight photo angle in (c)/(f) and ignores right-hand timestamps in the WhatsApp screenshot.
4. **Field rules** (`scripts/pipeline/lib.mjs`): Indian phone regex (accepts `+91 …`, `+91-…`, leading `0`,
   10-digit, spaced/dashed) → `libphonenumber-js` parse with region `IN` → valid E.164 only; name =
   text before the phone after stripping serial numbers/bullets/trailing dashes, rejected if it contains
   digits or is a header word; persons/count = parenthesised or trailing 1–2 digit number after the phone;
   dedupe by phone. A line with a garbled digit-run (≥ 8 digits) still counts as a row so a bad phone
   counts as a **wrong value**, not a silent miss.
5. **Metrics** (`evaluate()` in `lib.mjs`): greedy 1:1 match of extracted rows to GT rows by phone
   equality → name similarity; per field `correct`, `wrong`, `missed`, `attempts`; `accuracy =
   correct / total GT fields` (missed counts against accuracy). Extra rows are reported separately.

Honest limits of the spike: 12 rows × 6 synthetic samples (small n; 1 field = 0.83 %); no real scans,
no real handwriting, no camera shadows/glare beyond a synthetic gradient; one font for Devanagari
(Nirmala UI) and one scripted "handwriting" font (Ink Free) — the handwritten sample shows the wall,
it is not a handwriting benchmark. AI fallback cost is an explicitly-labelled estimate because no
price is recorded in the repo and Q-P5-3 (spend cap) is undecided / OQ-08 answered no-AI zero-cost.
