# Guest-list extraction — golden set (`tests/golden/import-extract/`)

Card EXT-1 (`t_65ba3a22`). **Synthetic data only** — no real guest list, no real PII.

Ported unchanged (bytes and ground truth) from the OCR-SPIKE-1 sample set
(`tests/spikes/ocr/samples/`, card `t_e231ee78`; see
`docs/orchestration/OCR-SPIKE-REPORT-2026-12-15.md` for the measured spark report). Names are
invented combinations and phone numbers are fictional sequential numbers in the Indian
mobile format `+91 90000 00001` … `+91 90000 00072`.

| Sample | File | Class (`kind`) | What it tests |
|---|---|---|---|
| a | `a_typed_pdf.pdf` | typed PDF with a real text layer (`typed_pdf_text_layer`) | PDF text-layer-first path, no OCR |
| b | `b_scanned_pdf.pdf` | image-only PDF (`scanned_pdf_image_only`) | rasterise + OCR fallback |
| c | `c_printed_photo.jpg` | photo of a printed list, 3.4° skew (`printed_photo`) | slight angle, noise, JPEG |
| d | `d_whatsapp.png` | WhatsApp-style screenshot (`whatsapp_chat_screenshot`) | names + numbers + count, timestamps as noise |
| e | `e_hinglish_devanagari.png` | Devanagari + Latin Hinglish rows (`hinglish_devanagari`) | Devanagari script (OCR language `eng+hin`) |
| f | `f_handwritten.jpg` | handwritten-style note photo (`handwritten_note_photo`) | the wall → `handwritten_suspected` + `needsReview` (no auto-extract) |

Each `<sample>.gt.json` is the ground truth (12 rows: `name`, `phone_e164`,
`phone_printed`, `persons`, `required_fields: [name, phone]`, `optional_fields: [persons]`).

## How it is used

`packages/core/src/modules/import-extract/accuracy.test.ts` runs the real product pipeline
(pdfjs text layer, `pdftoppm` — `tesseract` 5.4.0 + `tessdata_best`) over all six samples
and enforces OD-34:

- **a–e required-field gate ≥ 98 %**: measured **combined 99.17 % (119/120), name 98.33 %
  (59/60), phone 100 % (60/60), persons 100 % (60/60), extra rows 0** — identical to the
  OCR-SPIKE-1 numbers.
- **f handwritten**: `documentClass = 'handwritten_suspected'`, result `needsReview = true`,
  every row `needsReview = true` with issue `handwritten_suspected`; its accuracy is
  expected to be below the gate and is only logged, never auto-extracted.

`packages/core/src/modules/import-extract/crash-safety.test.ts` also uses a typed PDF, the
printed photo and the WhatsApp screenshot as valid inputs after corrupt-file probes.

## Local requirement

The accuracy and crash-safety tests need Tesseract 5.4.0 + `tessdata_best` and `pdftoppm` on
this machine (`test-support.ts` resolves the pinned local paths; a deployment/CI image
installs them per `docs/ai/IMPORT-EXTRACT.md`). `pnpm --dir packages/core test` runs them
with the rest of the module's unit tests (~13 s on 16 logical CPUs).

## Benchmark

`node packages/core/src/modules/import-extract/bench/benchmark.ts --pool-size=8
--single-runs=5 --concurrency=8,32` measures the warm-pool latency, concurrency latency and
throughput on `c_printed_photo.jpg`; see `docs/ai/IMPORT-EXTRACT.md` for the recorded run
and the auto-scale rule.
