# OCR-SPIKE-1 — free OCR engines on synthetic guest lists vs the 98 % field gate (OD-34)

| | |
|---|---|
| Card | `t_e231ee78` (OCR-SPIKE-1), owner `ih-ai` |
| Written | 2026-12-15 (UTC) |
| Decision measured | **OD-34** — no-AI guest extraction first, zero API cost; accuracy measured **on the required fields only**; **98 % gate** before any AI fallback; every number traceable |
| Spike location | `tests/spikes/ocr/` — throwaway, **not product code** |
| Repo state | branch `main`; HEAD was `a796b36` at card start and `9716844` at card end (moved by concurrent team/owner commits while this card ran — this card made **no commit**, touched no `apps/` or `packages/` file and no root `package.json`/lockfile) |
| Deliverable | this report + `tests/spikes/ocr/` (samples, ground truth, scripts, raw engine outputs, evidence) |

## 0. Answer in one line

**No engine clears the 98 % gate over all six samples once the handwritten sample (f) is included** — the
gate fails on **handwritten notes**, fields **name** (all three engines) and **phone** (Tesseract and EasyOCR
0/12; PaddleOCR 12/12). Excluding the handwritten wall, the **best engine is Tesseract 5.4.0 +
`tessdata_best`**: on samples a–e it scores **99.17 % combined** (119/120 required fields), **98.33 % name**
(59/60), **100 % phone** (60/60), **100 % persons** (60/60), at **~2.9 s/image wall** (14.42 s wall /
7.28 s CPU for the five OCR images) and the smallest footprint (237.88 MB install + 71.92 MB language packs).
Per OD-34 an AI fallback may be proposed **only for the failing fields of handwritten/**photo-of-handwriting
documents (name + phone, + persons where present); a labelled cost estimate is ~**$20 per 1,000 handwritten
files** at an assumed $3/$15 per Mtok (§6). But OQ-08 already answers **no AI / zero cost by default** and
Q-P5-3 (spend cap) is undecided, so the recommendation is the **zero-cost path now**: Tesseract pipeline for
typed/scanned/printed/WhatsApp/Hinglish inputs, and flag handwritten-class documents to **host review**
instead of auto-extracting them.

## 1. What was measured (OD-34)

OD-34 (`docs/orchestration/OWNER_DECISIONS.md`, 2026-12-15) records the owner's words:
*"phle ocr se fir percentage ke kitne % data correct extract hua hai agar percentage 98% se kam h to AI ka
use … percentage bhi sirf us data ki jo jarurat ka hai faltu data nhi … sari chijje tracable honi chahiye
analysis ke sath"* — i.e. (1) local free OCR first, zero API cost; (2) accuracy per **required field**
(name, phone, count/persons where present), not whole-page text; (3) if required-field accuracy is
**below 98 %**, an AI fallback may be used **only for the fields that fail**; (4) every number traceable
(command → output → analysis).

### 1.1 Sample set — synthetic only, ground truth beside each file

All names are invented combinations; all phone numbers are fictional sequential numbers in the Indian
mobile format `+91 9000000001` … `+91 9000000072`. **No real guest list, no real PII, no secret.**
Ground truth = the `.gt.json` file next to each sample (never memory), 12 rows each
(name + phone + persons):

| Sample | File | Kind | Rows | What it tests |
|---|---|---|---|---|
| a | `a_typed_pdf.pdf` | typed PDF with a real **text layer** (reportlab Helvetica; 410 chars found by pdfjs) | 12 | PDF text-layer-first path (no OCR needed) |
| b | `b_scanned_pdf.pdf` | flattened/scanned PDF, **image only** (Pillow image-PDF at 150 dpi; 0 chars text layer) | 12 | PDF → rasterise → OCR fallback |
| c | `c_printed_photo.jpg` | "photo" of a printed list: 3.4° perspective/rotation, lighting gradient, sensor noise, JPEG 80 | 12 | slightly angled printed paper |
| d | `d_whatsapp.png` | WhatsApp-style chat screenshot: 3 bubbles, serial-numbered names + phones + “(persons)”, group title, senders and timestamps as noise | 12 | chat screenshot with names + numbers |
| e | `e_hinglish_devanagari.png` | Hinglish/Devanagari list: 8 Devanagari names + 4 Latin-script Hinglish rows (“Sharma Parivaar”, “Verma Ji”, …), Nirmala UI rendering via Chromium | 12 | Devanagari + mixed script |
| f | `f_handwritten.jpg` | handwritten-style note photo: Ink Free script font, 1.8° angle, paper gradient/noise/blur/"photo of a sheet" — **"to see the wall"** | 12 | the wall |

Required fields per row: **name, phone** (`+` **persons/count** where present, in every sample).
`tests/spikes/ocr/samples/*.gt.json` carry `name`, `phone_e164`, `phone_printed`, `persons`; the
generator is `scripts/samples/samples-data.json` + `gen_docs.py` + `render_html.mjs` + `postprocess.py`.
Phone formats deliberately vary (`+91 90000 00001`, `9000000002`, `+91-90000-00003`, `090000 00004`,
`90000 00005`, …) to exercise the regex + `libphonenumber-js` normaliser.

## 2. Pipeline measured (rules, no LLM)

Identical downstream rules for every engine (`scripts/pipeline/lib.mjs`); the engine only supplies
word/line boxes (`evidence/raw/<engine>.json`). Reproduce with `tests/spikes/ocr/README.md`.

1. **PDF text layer first** (`pdfjs-dist` 6.5.438): extract text items with coordinates. Sample (a):
   410 chars → used directly, **no engine call**. Sample (b): 0 chars → rasterise with
   `pdftoppm -r 150 -png -singlefile` (poppler 24.04.0) → OCR fallback.
2. **OCR fallback** → normalised boxes `{text, x0, y0, x1, y1, conf}`:
   Tesseract TSV (word boxes, `--psm 6`, `--tessdata-dir tools/tessdata_best`, `-l eng` or `eng+hin`
   for e); EasyOCR `readtext(detail=1, paragraph=False)` (word boxes, `gpu=False`); PaddleOCR
   `predict()` (line boxes, CPU, `enable_mkldnn=False` — see §3).
3. **Row/column geometry**: skew-aware — estimate the row slope from horizontally adjacent boxes
   (median dy/dx), shear y, cluster into lines by vertical proximity (tolerance 0.55 × median box height
   × 0.75), join each line left→right. This aligns rotated rows in c (k≈0.061) and f (k≈0.034) and
   rejects the right-hand timestamps in d (k=0).
4. **Field rules**: Indian mobile regex
   `(?<!\d)(?:\+?91[\s.\-]?)?0?[6-9]` `(?:[\s.\-]?\d){9}(?!\d)` → strip non-digits → candidate
   `+91XXXXXXXXXX` → `libphonenumber-js` 1.13.18 `parsePhoneNumberFromString(…, 'IN').isValid()` →
   E.164; name = text before the phone after stripping serial numbers/bullets/trailing dashes, rejected
   if it has digits or is a header word; persons = parenthesised or trailing 1–2-digit number after the
   phone; dedupe by phone. A line with a garbled digit-run (≥ 8 digits) still becomes a row so a bad
   phone counts as **wrong**, not a silent miss.
5. **Metrics**: greedy 1:1 row match (phone equality → name similarity ≥ 0.5); per field `correct`,
   `wrong`, `missed`, `attempts`; `accuracy = correct / total GT fields` (missed counts against
   accuracy; extra rows reported separately). Name comparison is strict normalized equality (Unicode NFC,
   case-folded, whitespace collapsed, edge punctuation stripped) — **missing spaces count as wrong**
   (relevant to PaddleOCR's handwriting output, §4.3).

**Text-layer-first is worth it (measured):** on (a) the text layer gives name 12/12, phone 12/12,
persons 12/12 (100 %); the *same* PDF through Tesseract OCR gives name 11/12 (`Ananya Iyer` →
`Ananya lyer`), core **95.83 %**, in 2.39 s wall — the text layer is exact and faster
(`evidence/a-ocrcheck.log`, `evidence/a-ocrcheck.json`).

## 3. Engines compared (free/open only)

Downloads: trusted sources only, version pinned, licence read, SHA-256 recorded, Defender-scanned,
manifest rows in `tests/spikes/ocr/DOWNLOADS.md` (evidence `evidence/downloads-sha256.txt`,
`evidence/model-sha256.txt`, `evidence/defender-scans.txt`, `evidence/sizes.txt`).

| Engine | Exact version | Licence | Installed size | Models / lang packs (size) | Language coverage (launch set OD-10: en, hi, mr, gu, bn, ta, te) | Callable from |
|---|---|---|---|---|---|---|
| **Tesseract** (UB Mannheim build) | `tesseract v5.4.0.20240606` (leptonica 1.84.1) | **Apache-2.0** (`LICENSE` from tag 5.4.0; 202 lines) | **237.88 MB** installed (`C:\Program Files\Tesseract-OCR`) + `tessdata_best` **71.92 MB** | `tessdata_best` `main` @ 2026-12-15: eng 15,400,601 B, hin 11,895,564 B, mar 13,437,670 B, guj 8,515,761 B, ben 11,045,427 B, tam 6,023,201 B, tel 9,098,795 B (all SHA-256 recorded) | **7/7** launch languages installed (eng, hin, mar, guj, ben, tam, tel) | Native CLI binary (Node-callable via `child_process`; Python via subprocess); no model load per call |
| **EasyOCR** | **1.7.2** (torch 2.15.0, torchvision 0.29.2, 26 packages) | **Apache-2.0** (`easyocr-1.7.2.dist-info/LICENSE`). Model weights ship from EasyOCR's own GitHub releases; **no separate model-licence file** — recorded as a gap to re-check before production | **1,012.19 MB** venv + **299.17 MB** models (craft_mlt_25k 83,152,330 B; english_g2 15,143,997 B; devanagari 215,406,870 B; SHA-256 recorded) | detection CRAFT + recognition `english_g2`, `devanagari` (downloaded on first use) | `all_lang_list` has **86** codes; launch set present: en, hi, mr, bn, ta, te (**6/7**, no Gujarati) | **Python-only** |
| **PaddleOCR** | **paddleocr 3.8.0**, **paddlepaddle 3.3.1**, **paddlex 3.8.0** (72 packages) | **Apache-2.0** (`paddleocr-3.8.0.dist-info/LICENSE`; paddlex Apache-2.0; paddlepaddle `Apache Software License`). Models: all four model cards say `license: apache-2.0` | **851.53 MB** venv + **224.69 MB** models | PP-OCRv6_medium_det 61,960,476 B + PP-OCRv6_medium_rec 76,465,087 B (en); PP-OCRv5_server_det 87,932,887 B + devanagari_PP-OCRv5_mobile_rec 7,836,203 B (hi) — SHA-256 recorded | 102 distinct language codes in its groups (49 Latin, 33 Cyrillic, 13 Devanagari, 8 Arabic, 3 Eslav) + specific en/ta/te/…; launch set supported: en, hi, mr, ta, te (**5/7**, no gu/bn model in 3.8.0's mapping) | **Python-only** |

Notes:
- PaddleOCR's default CPU path (oneDNN/mkldnn) **crashed on this machine** with
  `NotImplementedError: (Unimplemented) ConvertPirAttribute2RuntimeAttribute not support [pir::ArrayAttribute<pir::DoubleAttribute>]`
  (paddlepaddle 3.3.1 / paddlex 3.8.0; log `evidence/probe-paddle.log`). It was run with
  `enable_mkldnn=False`; that is a large part of its measured slowness below.
- EasyOCR/PaddleOCR timings include model load only where stated: init (cached weights) EasyOCR en
  **2.783 s**, en+hi **28.052 s**; PaddleOCR en **6.786 s**, hi **14.991 s**. Model download time is
  excluded (separate, ~1–2 min each).
- Machine: Windows 11, **16 logical CPUs**, Node **v24.13.1**, pnpm 10.29.2, spike Python **3.12.1**;
  CPU time = `time.process_time()` (all threads) for Python engines and `psutil` child sampling for the
  Tesseract CLI. No GPU.

## 4. Results

All numbers below are the output of `node scripts/pipeline/run_metrics.mjs` (`evidence/metrics.log`,
machine-readable `evidence/metrics.json`, extracted rows `evidence/extracted-rows.json`, generated
tables `evidence/tables.md`). Required-field core accuracy = (names correct + phones correct) /
(12 names + 12 phones per sample).

### 4.1 Table 1 — engine × sample (required fields; persons where present)

| Engine | Sample | Names correct/total | Phones correct/total | Persons correct/total | Wrong N/P/Per | Missed N/P/Per | Core acc. % | Wall s | CPU s |
|---|---|---|---|---|---|---|---|---|---|
| pdfjs text layer (no OCR) | a typed PDF | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — | — |
| tesseract | a typed PDF (text layer) | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — | — |
| tesseract | b scanned PDF | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 2.31 | 1.09 |
| tesseract | c printed photo | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 2.42 | 1.19 |
| tesseract | d WhatsApp screenshot | 11/12 | 12/12 | 12/12 | 1/0/0 | 0/0/0 | **95.8** | 2.32 | 1.63 |
| tesseract | e Hinglish/Devanagari | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 4.01 | 1.80 |
| tesseract | f handwritten | 4/12 | 0/12 | 0/12 | 6/10/0 | 2/2/12 | **16.7** | 3.35 | 1.58 |
| **tesseract** | **OCR path b–f (incl. handwritten)** | **51/60 (85.0 %)** | **48/60 (80.0 %)** | **48/60** | 7/10/0 | 2/2/12 | **82.50 %** | **14.42** | **7.28** |
| easyocr | a typed PDF (text layer) | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — | — |
| easyocr | b scanned PDF | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 13.46 | 62.70 |
| easyocr | c printed photo | 12/12 | 12/12 | 11/12 | 0/0/0 | 0/0/1 | **100.0** | 19.68 | 99.27 |
| easyocr | d WhatsApp screenshot | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 14.01 | 64.22 |
| easyocr | e Hinglish/Devanagari | 11/12 | 12/12 | 5/12 | 1/0/0 | 0/0/7 | **95.8** | 28.85 | 152.31 |
| easyocr | f handwritten | 0/12 | 0/12 | 0/12 | 0/0/0 | 12/12/12 | **0.0** | 19.29 | 100.84 |
| **easyocr** | **OCR path b–f (incl. handwritten)** | **47/60 (78.3 %)** | **48/60 (80.0 %)** | **40/60** | 1/0/0 | 12/12/20 | **79.17 %** | **95.30** | **479.34** |
| paddleocr | a typed PDF (text layer) | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — | — |
| paddleocr | b scanned PDF | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 135.51 | 516.83 |
| paddleocr | c printed photo | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 217.77 | 729.69 |
| paddleocr | d WhatsApp screenshot | 11/12 | 12/12 | 12/12 | 1/0/0 | 0/0/0 | **95.8** | 142.50 | 484.05 |
| paddleocr | e Hinglish/Devanagari | 10/12 | 12/12 | 12/12 | 2/0/0 | 0/0/0 | **91.7** | 785.20 | 2602.78 |
| paddleocr | f handwritten | 8/12 | 12/12 | 12/12 | 4/0/0 | 0/0/0 | **83.3** | 188.69 | 754.70 |
| **paddleocr** | **OCR path b–f (incl. handwritten)** | **53/60 (88.3 %)** | **60/60 (100.0 %)** | **60/60** | 7/0/0 | 0/0/0 | **94.17 %** | **1469.66** | **5088.05** |

(Per-sample name/phone % for the 11/12 or 10/12 rows: 11/12 = 91.7 %, 10/12 = 83.3 %, 4/12 = 33.3 %,
0/12 = 0 %; core % combines name+phone: e.g. tesseract d = (11+12)/24 = 95.8 %.)

### 4.2 Table 2 — the 98 % gate view (pipeline: text layer on a, engine OCR on b–f)

| Engine | a–f all 6 samples (core name+phone) | Name acc. | Phone acc. | a–e (handwritten excluded) core | Name acc. (a–e) | Phone acc. (a–e) | Clears 98 % on a–e? |
|---|---|---|---|---|---|---|---|
| tesseract | 123/144 (85.42 %) | 87.50 % | 83.33 % | 119/120 (**99.17 %**) | 98.33 % | 100.00 % | **yes** |
| easyocr | 119/144 (82.64 %) | 81.94 % | 83.33 % | 119/120 (**99.17 %**) | 98.33 % | 100.00 % | **yes** |
| paddleocr | 137/144 (95.14 %) | 90.28 % | 100.00 % | 117/120 (**97.50 %**) | 95.00 % | 100.00 % | **no** |

Persons (where present, a–e): Tesseract **60/60 (100 %)**, PaddleOCR **60/60 (100 %)**, EasyOCR
**52/60 (86.7 %)** — EasyOCR misses persons in Devanagari sample e (5/12; it reads `२` for 2 or drops the
box) and one in c. Persons on f: Tesseract 0/12 (phone garbled → suffix lost), EasyOCR 0/12, PaddleOCR 12/12.

### 4.3 Wrong values (every wrong/missed value is in `evidence/wrong-values.log`; `evidence/extracted-rows.json`)

- **tesseract / d_whatsapp**: name `Shalini Iyer` → `Shalini lyer` (1 wrong name, phone right, persons right).
- **tesseract / f_handwritten**: 6 wrong names (e.g. `Anil Kumar` → `Avil Kamar +d`, `Reena Gupta` →
  `Reeva Gupta`), 10 wrong phones (e.g. `+919****0062` → `4000000062 4`), 2 missed names, 2 missed
  phones, 12 missed persons, 1 extra row (`41 40000 00061 2`). Every phone on f starts with `4` instead of
  `9` (the stylised `9` reads as `4`), so all 12 fail the Indian-mobile rule.
- **easyocr / e_hinglish_devanagari**: name `करण मल्होत्रा` → `करण मल्हात्रा` (1 wrong name); 7 persons
  missed because the Devanagari recogniser returns Devanagari numerals (`२`, `३`, …) or drops the number —
  core names+phones otherwise 23/24.
- **easyocr / f_handwritten**: 0/12 names, 0/12 phones (all missed), 2 extra rows; the script font is
  outside its Latin recogniser's vocabulary.
- **paddleocr / d_whatsapp**: name `Shalini Iyer` → `Shalini lyer` (same failure as Tesseract).
- **paddleocr / e_hinglish_devanagari**: `सुनीता मेहता` → `सुनीता ा मेहता` (extra matra) and
  `अर्जुन रेड्डी` → `अर्जन रेड्डी` (2 wrong names).
- **paddleocr / f_handwritten**: 4 wrong names, all **spacing-only**: `KavitaDevi`, `ManishTiwari`,
  `ReenaGupta`, `SitaRam` (letters all correct, space dropped; strict normalised comparison counts them
  wrong). Its phones are 12/12 and persons 12/12 on handwriting — the only engine that read the
  handwritten phone digits.

### 4.4 Per-engine verdict

- **Tesseract 5.4.0 + `tessdata_best` — chosen.** Fastest and smallest by a wide margin (2.3–4.0 s/image
  wall; total 14.42 s wall / 7.28 s CPU for 5 images; 237.88 MB + 71.92 MB; works via a single CLI
  binary). Clears the 98 % gate on every non-handwritten class (a–e: **99.17 %** combined, 98.33 % name,
  100 % phone, 100 % persons) and gets 12/12 Devanagari names on e. One name/lettererror on d
  (`Iyer`→`lyer`) is the only non-handwritten miss. Fails handwriting (16.67 % core; 0/12 phones).
- **EasyOCR 1.7.2 — not chosen.** Same a–e core score as Tesseract (119/120 = 99.17 %, name 98.33 %,
  phone 100 %) but **6.6× slower wall / 66× CPU** (95.3 s wall, 479.34 s CPU), 4× the disk
  (1,012 MB venv + 299 MB models), weaker persons (52/60 on a–e; Devanagari numerals fail), 1 name error
  on e, and 0 % on handwriting. It adds no required-field accuracy over Tesseract.
- **PaddleOCR 3.8.0 — not chosen as default.** Best on the handwritten wall (f: 8/12 names strict —
  12/12 if spacing-insensitive — and **12/12 phones**, core 83.33 %), and 100 % phones/persons on b–f,
  **but** it misses the 98 % gate on non-handwritten too (a–e 117/120 = **97.50 %**, name 95.0 %: the
  `Iyer` error on d + two Devanagari name errors on e), and it is **~100× slower than Tesseract**
  (1,469.66 s wall / 5,088.05 s CPU for five images; 135–785 s per image, sample e alone 785 s /
  13.1 min), with 852 MB + 225 MB footprint, Python-only, and it needed `enable_mkldnn=False` because
  the default oneDNN path crashed on this CPU. Worth remembering only as a possible zero-cost second
  pass for handwriting if latency were ever acceptable; it still does not clear 98 % on handwriting names.

## 5. The 98 % gate — exact answer

- **Does the best engine clear 98 % on the required fields?**
  - **Over all six samples (incl. the handwritten wall): NO.** Best overall a–f = PaddleOCR
    **95.14 %** (137/144); Tesseract 85.42 % (123/144); EasyOCR 82.64 % (119/144).
  - **Over the five non-handwritten classes (a–e): YES for Tesseract (and EasyOCR):** Tesseract
    **119/120 = 99.17 %** combined, **name 59/60 = 98.33 %**, **phone 60/60 = 100 %**,
    **persons 60/60 = 100 %**.
- **If not, exactly which fields fail?**
  - **Handwritten documents (sample f):** **name** fails for all three engines (Tesseract 4/12 = 33.3 %,
    EasyOCR 0/12 = 0 %, PaddleOCR 8/12 = 66.7 % strict — 12/12 only if missing spaces are forgiven),
    and **phone** fails for Tesseract (0/12) and EasyOCR (0/12); PaddleOCR's phone 12/12 is the one
    passing phone path. Persons (where present) fail for Tesseract/EasyOCR (0/12), pass for PaddleOCR.
  - **Non-handwritten:** only **name** has any error for Tesseract (1/60 on d: `Iyer`→`lyer`, 98.33 % —
    still above 98 %); PaddleOCR's name accuracy is 95.0 % on a–e (fails), driven by d (1) and e (2).
    Phone and persons pass 100 % for Tesseract on a–e.

## 6. Recommendation

1. **Engine + pipeline:** **Tesseract 5.4.0 (UB Mannheim) + `tessdata_best`** (all 7 launch language packs
   installed), pipeline as measured: **pdfjs text layer first → rasterise + Tesseract OCR fallback →
   skew-aware line geometry → phone regex + `libphonenumber-js` (`IN`, E.164) → name/persons rules →
   dedupe**. Keep all thresholds/field rules data-driven (R-1) when it becomes product code; the spike
   itself is not product code.
2. **Fields and the AI fallback (OD-34):** the only place an AI fallback may be proposed is
   **handwritten-class documents**, for the fields that fail there: **name and phone** (and persons
   where present). Nothing else needs an AI fallback on this evidence.
3. **Zero-cost default is what should ship now:** OQ-08 records the owner's direction “no AI / zero cost”
   and `ai.enabled` default false; **Q-P5-3 (spend cap) is still undecided — no number is invented
   here**. For handwritten-class inputs the zero-cost path is to **flag the file for host review**
   (“could not read reliably — please check/edit”) instead of auto-extracting; the mandatory
   human-review grid of ADR-011 already exists for imports.
4. **Cost estimate per 1,000 files if an AI fallback is later enabled for handwritten files** (clearly an
   **assumption, not a decision**; no vendor price is recorded in the repo):
   - Measured failing sample f is 1720 × 2210 px ≈ 3.80 M px. Using the common vision estimate
     ~pixels/750 ≈ **5,068 input tokens** per image + ~250 prompt tokens → **5.32 k input tokens/file**;
     12 rows × ~20 output tokens + schema ≈ **0.29 k output tokens/file**.
   - Per 1,000 handwritten files: **5.32 M input tokens + 0.29 M output tokens**.
   - At an illustrative **$3 / M input, $15 / M output** → 5.32 × 3 + 0.29 × 15 = **≈ $20.3 per 1,000
     handwritten files** (≈ $0.02/file). General formula: `cost = 5.32·Pin + 0.29·Pout` USD per 1,000
     files, `Pin`/`Pout` in $ per million tokens. If only 5–10 % of uploads are handwritten, the blended
     cost is ~$1–2 per 1,000 mixed uploads. If the model re-reads only cropped failing rows instead of
     the whole page, input tokens drop further but call count rises; not estimated here. The actual
     provider, model price and monthly cap remain the owner's decision (Q-P5-3 / OQ-08).
5. **Language note:** Tesseract had all 7 launch-language packs available and read Devanagari 12/12 on
   sample e (`eng+hin`); PaddleOCR 3.8.0 has no Gujarati/Bengali model in its mapping and EasyOCR has no
   Gujarati, so for the full launch set Tesseract is the only one of the three with all seven packs
   installed. Only `eng` and `hin` were exercised by the samples; mar/guj/ben/tam/tel packs are
   installed and SHA-256-recorded but **not accuracy-tested** by this spike (honest gap).
6. **Limitations of the evidence:** 12 synthetic rows per sample (1 field = 0.83 %), one synthetic
   Devanagari font (Nirmala UI) and one scripted “handwriting” font (Ink Free); no real scans/camera
   shadows/glare, no real handwriting; a single Tesseract PSM 6 config; skew correction tuned on these
   two angled samples; `verify`-style phonetic name matching was not attempted (strict normalized
   equality only). These do not change the gate verdict on this set but should be widened in the golden
   set (`docs/ai/AI_EVALUATION.md` §2) before production thresholds are fixed.

## 7. Evidence and traceability (OD-34 point 4)

Everything lives in `tests/spikes/ocr/`; commands and outputs were run on 2026-12-15 on this machine
(Windows 11, 16 logical CPUs, Node v24.13.1, pnpm 10.29.2, spike Python 3.12.1). Key commands:

```bash
cd tests/spikes/ocr

# samples regenerated from synthetic data (no real PII)
engines/venv-tools/Scripts/python.exe scripts/samples/gen_docs.py
node scripts/samples/render_html.mjs
engines/venv-tools/Scripts/python.exe scripts/samples/postprocess.py

# pdfjs text layer: a = 410 chars (used), b = 0 chars (→ OCR fallback)
node scripts/pipeline/pdf_text_layer.mjs samples/a_typed_pdf.pdf evidence/raw/pdfjs_text_layer.json
#   -> pdfjs 6.5.438: pages=1 chars=410 items=41
node scripts/pipeline/pdf_text_layer.mjs samples/b_scanned_pdf.pdf evidence/raw/pdfjs_text_layer_b.json
#   -> pdfjs 6.5.438: pages=1 chars=0 items=0
pdftoppm -r 150 -png -singlefile samples/b_scanned_pdf.pdf evidence/pages/b_scanned_pdf

# engines (versions pinned, see DOWNLOADS.md)
engines/venv-tools/Scripts/python.exe   scripts/engines/run_tesseract.py --jobs evidence/jobs.json --out evidence/raw/tesseract.json
engines/venv-easyocr/Scripts/python.exe scripts/engines/run_easyocr.py  --jobs evidence/jobs.json --out evidence/raw/easyocr.json
engines/venv-paddleocr/Scripts/python.exe scripts/engines/run_paddle.py  --jobs evidence/jobs.json --out evidence/raw/paddleocr.json

# metrics + tables
node scripts/pipeline/run_metrics.mjs   | tee evidence/metrics.log
node scripts/pipeline/summarize.mjs     > evidence/tables.md
node scripts/pipeline/peek_wrong.mjs    > evidence/wrong-values.log
```

Captured outputs (files under `tests/spikes/ocr/evidence/`):

- `metrics.log` / `metrics.json` — the tables above with attempts/correct/wrong/missed per field;
  `extracted-rows.json` — the exact parsed rows (`name`, `phone_e164`, `persons`, `raw_line`) per
  engine × sample; `tables.md`; `wrong-values.log`.
- `raw/tesseract.json`, `raw/easyocr.json`, `raw/paddleocr.json` — raw boxes + per-sample wall/CPU
  seconds + init seconds; `raw/*.log`; `raw/pdfjs_text_layer.json`, `raw/pdfjs_text_layer_b.json`;
  `pages/b_scanned_pdf.png`, `pages/a_typed_pdf.png`; `a-ocrcheck.json` / `a-ocrcheck.log` (text-layer vs
  OCR on the typed PDF: 100 % vs 95.83 %).
- `sizes.txt` — `tesseract_install 237.88 MB`, `tessdata_best 71.92 MB`, `venv_easyocr 1012.19 MB`,
  `easyocr_models 299.17 MB`, `venv_paddleocr 851.53 MB`, `paddle_models 224.69 MB`,
  `venv_tools 88.64 MB`, spike `node_modules 252.10 MB`.
- `downloads-sha256.txt`, `model-sha256.txt`, `defender-scans.txt`, `licences/` (Tesseract 5.4.0
  Apache-2.0 text, tessdata_best Apache-2.0 README, EasyOCR/PaddleOCR dist-info LICENSE copies),
  `pip-freeze-{easyocr,paddleocr,tools}.txt`, `langs-easyocr.txt`, `langs-paddle.txt`,
  `probe-paddle.log` (the oneDNN/PIR crash with default mkldnn).
- Samples + GT: `samples/*.{pdf,jpg,png}` and `samples/*.gt.json`; generator definitions
  `scripts/samples/samples-data.json`; `samples/_raw/` and `samples/_b_scanned_page.png` are
  intermediate renders (the six samples are the ones with `.gt.json` beside them).
- Manifest with source / version / licence / size / SHA-256 / Defender scan per download:
  `tests/spikes/ocr/DOWNLOADS.md`.

## 8. Compliance with the card

- Spike lives only under `tests/spikes/ocr/` (+ this report under `docs/orchestration/`).
- **No change to `apps/` or `packages/`**, **no new dependency in any `package.json` outside the spike
  folder** (spike has its own `package.json` + `pnpm-lock.yaml`, installed with `pnpm install
  --ignore-workspace`; root lockfile not touched by this card), **no commit made**.
- No secret written; no real personal data (synthetic names and fictional sequential numbers only);
  no downloads other than the manifest rows above; Defender scans recorded; every claim above has a
  command/file behind it.
- Nothing here is an owner decision or an ADR change: OD-34 stays the gate; Q-P5-3 cap stays undecided;
  OQ-08's no-AI/zero-cost default stands.
