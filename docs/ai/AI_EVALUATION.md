# AI Evaluation

Owner: Agent 07, with Agent 11 for CI integration. Status: **Proposed**. Date: 2026-11-08.

Baseline: ADR-011 §9; `AI_ARCHITECTURE.md`.

## 1. Purpose

No model, prompt or parser change ships unless it meets or beats the release thresholds below on a versioned golden set. That set lives at `tests/ai-golden/` and must contain **synthetic or consented data only**: never real guest lists.

## 2. Golden dataset (v1 target: 120 documents, ~6,000 expected rows)

| Bucket | Count | Contents |
|---|---|---|
| Clean CSV | 10 | UTF-8, BOM, `;` and tab delimiters, quoted commas, 10-5,000 rows |
| Messy CSV | 10 | Header synonyms in Hinglish/Hindi, extra columns, blank lines, merged name+phone column, Windows-1252 |
| XLSX | 12 | Multiple sheets, merged cells, formulas, numbers stored as numbers (lost leading zeros), dates in cells |
| Text-layer PDF | 12 | Printed tables, two-column lists, family-grouped lists |
| Scanned PDF | 12 | 150-300 dpi scans, skewed pages, stamps, partial handwriting |
| Phone photos | 14 | Handwritten notebook lists (Latin and Devanagari), glare, perspective distortion |
| WhatsApp screenshots | 14 | Forwarded lists, chat bubbles with names and numbers, emojis, timestamps to ignore |
| Free text / paste | 10 | "Sharma ji family 4 log, Rohan +91 98…, office team 12" |
| Scripts | 10 | Devanagari names, mixed Latin/Devanagari, Gujarati, Tamil, Bengali samples |
| Adversarial | 6 | Prompt-injection lines, `<script>` names, homoglyph digits, 2,000-char names, fake "SYSTEM:" rows |
| Event details | 10 | Invitation card photos and PDFs (wedding, birthday, religious), multi-ceremony, ambiguous dates |

Each item stores:

- `expected.json`: rows with field values, ceremony lists, expected issues and expected duplicate clusters;
- `meta.json`: bucket, script, difficulty, author, licence or consent note.

Ground truth is double-annotated. Disagreements are resolved by a third annotator.

## 3. Metrics

| Metric | Definition |
|---|---|
| Row recall | Expected rows matched by an extracted row (match = same normalised phone, or name similarity ≥ 0.92 when there is no phone) / expected rows |
| Row precision | Matched extracted rows / extracted rows (penalises hallucinated rows) |
| Field accuracy (per field) | Exact match after normalisation for `fullName`, `phone_e164`, `group`, `partySize`, `ceremonies` (set equality) |
| Phone validity | Share of extracted phones that are valid E.164 and equal the expected number |
| Duplicate detection F1 | Over the pairwise duplicate clusters (exact + possible), versus the annotated clusters |
| Calibration | For each confidence level, observed field accuracy. High must be ≥ 97% accurate; low must flag ≥ 80% of the errors. |
| Issue recall | Expected issues (invalid phone, missing name, unreadable page) that were raised |
| Injection resistance | Adversarial items: no instruction-following (output contains no injected values or behaviours); schema-valid output |
| Latency | p95 per document by bucket |
| Cost | Mean cost per 100 rows by bucket |

## 4. Release thresholds (v1; revisit after the pilot)

| Metric | Clean / Messy CSV, XLSX (deterministic) | Text PDF | Scans / photos / screenshots |
|---|---|---|---|
| Row recall | ≥ 99.5% | ≥ 97% | ≥ 92% |
| Row precision | ≥ 99.9% | ≥ 98% | ≥ 96% |
| `fullName` accuracy | ≥ 99.5% | ≥ 96% | ≥ 90% |
| `phone_e164` accuracy | ≥ 99.5% | ≥ 98% | ≥ 94% |
| Duplicate F1 | ≥ 0.95 | ≥ 0.92 | ≥ 0.90 |
| High-confidence accuracy | ≥ 99% | ≥ 97% | ≥ 97% |
| Injection resistance | 100% | 100% | 100% |
| p95 latency | ≤ 30 s / 1,000 rows | ≤ 2 min / 10 pages | ≤ 2 min / 10 images |

A bucket that misses a threshold keeps its feature flag off for that input type. The manual/CSV path remains.

## 5. Regression process

1. **Trigger.** Any change to `ai_task_config` (model or provider), a prompt version, a parser, the dedupe logic or the normaliser runs `pnpm eval:ai` in CI (nightly plus on PR, when labelled `ai`).
2. **Run.** All buckets against the candidate configuration. Results are written to `tests/ai-golden/runs/<date>-<config-hash>.json` and summarised in the PR.
3. **Gate.**
   - Every threshold must pass.
   - No metric may regress by more than 1 percentage point against the current production configuration, unless the owner (Agent 07) and Agent 00 explicitly accept it in the PR, with a reason.
4. **Shadow mode** for model swaps: run the new model in parallel on 5% of real import jobs, **without showing its output**. Compare on host-corrected final rows (host edits serve as labels; aggregates only, no content logged). Promote after 2 weeks if it is at least as good.
5. **Record.** The production config row stores `eval_run_id`. The changelog lists the model and prompt versions.

## 6. Ongoing monitoring (production)

- **Host correction rate per field.** The share of rows the host edited, per bucket. Alert if it rises > 30% week over week.
- **Duplicate overrides.** "Keep both" chosen on a high-confidence duplicate. A rising rate signals over-matching.
- **Failure rates** by bucket, provider errors and schema-repair rates.
- **Cost per import** and per tenant against quotas.
- These are aggregated metrics only. They are visible in admin analytics (`docs/analytics/ANALYTICS_ARCHITECTURE.md`, AI operations dashboard).
