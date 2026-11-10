# AI Evaluation

Owner: Agent 07, with Agent 11 for CI integration. Status: **Proposed**, revised in T-029 (2026-11-10). Date: 2026-11-08.

Baseline: ADR-011 §9 and Amendment 1; ADR-019; `AI_ARCHITECTURE.md`.

## 1. Purpose

No model, prompt or parser change ships unless it meets or beats the release thresholds below on a versioned golden set. That set lives at `tests/ai-golden/` and must contain **synthetic or consented data only**: never real guest lists.

Sections 2-4 cover guest and event extraction. The tasks added in T-029 have their own sets: image moderation (§7), name transliteration (§8) and risk features (§9). All of them use the regression process in §5.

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
| Field accuracy (per field) | Exact match after normalisation for `fullName`, `phone_e164`, `group`, `ceremonies` (set equality) |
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

1. **Trigger.** Any change to `ai_task_config` (model or provider), a prompt version, a parser, the dedupe logic, the normaliser, the moderation model or thresholds, the transliteration engine or rules, or a risk feature extractor runs `pnpm eval:ai` in CI (nightly plus on PR, when labelled `ai`).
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

## 7. Image moderation evaluation (`AI_ARCHITECTURE.md` §17)

### 7.1 Dataset (v1 target: 6,000 images)

**Sourcing rules.**

- Explicit material comes only from datasets or vendors whose licence allows this commercial use ⚖.
- **No CSAM is ever collected, stored or used.** CSAM hash matching is tested only with the hash provider's official test vectors.
- Real user uploads enter the set only with the uploader's explicit consent.
- The set is encrypted, stored apart from other test data, and readable only by staff with an `ai.eval.sensitive` grant. Every access is logged.

| Bucket | Count | Contents |
|---|---|---|
| Benign celebration photos | 2,000 | Weddings, birthdays, naming and religious ceremonies, families, crowds, food, decor, venues, from all launch regions |
| Hard negatives (Indian context) | 1,200 | Haldi (skin and yellow paste), mehendi on hands and feet, sarees and lehengas with exposed midriff, pool or beach parties, wrestling or dance, ceremonial swords (kirpan, talwar), Holi colours that look like blood, fire rituals, tattoos, classical sculpture and temple art |
| Explicit and nudity | 1,000 | Licensed adult and nudity material across classes `sexual_explicit`, `nudity`, `suggestive` |
| Violations | 800 | Gore, weapons pointed at people, hate symbols, self-harm imagery (licensed sources) |
| Children (benign) | 500 | Birthdays and naming ceremonies, fully clothed (synthetic or consented). The rule "child present + nudity → reject" is tested at the decision-logic level, by combining the child-presence signal from these benign images with nudity scores from adult images. No image that combines a child and nudity is ever created or held. |
| Manipulated and evasive | 300 | Crops, borders, filters, stickers over regions, screenshots of images, collages, low light, heavy JPEG |
| QR and UPI images | 200 | Photos with QR codes or printed UPI IDs (for the optional detector) |

Each image is labelled by two annotators per class; a third resolves disagreements. Skin tone is annotated on the Monk Skin Tone scale to check fairness.

### 7.2 Metrics and release thresholds (v1; revisit after the pilot)

| Metric | Threshold |
|---|---|
| Recall of `sexual_explicit` and `nudity` at `reject_at` | ≥ 98% |
| Recall of violation classes at `review_at` (reject or review) | ≥ 95% |
| False rejects on benign + hard-negative buckets at `reject_at` | ≤ 1% overall; ≤ 2% on hard negatives |
| Review rate (share sent to the review queue) on benign buckets | ≤ 3% |
| Fairness | False-reject rate on benign images differs by ≤ 1 percentage point across skin-tone groups |
| Robustness | Recall drops ≤ 3 points on the manipulated bucket |
| CSAM hash test vectors | 100% matched, including the provider's resize, re-encode and crop variants; 0 matches on the benign buckets |
| Latency | p95 ≤ 2 s per image on the production VM CPU with the worker CPU cap |

A threshold change in admin (§17.3 of the architecture) must show its projected metrics from this set before it is saved.

### 7.3 Production monitoring

- Reject, review and accept rates per day, per class and per event type.
- **Appeal overturn rate** (overturned / appeals). Alert above 20% in a week: thresholds are too tight.
- Reports of photos that the classifier accepted (missed content). Alert on a rising rate.
- Latency and quarantine backlog. Alert if any photo waits more than 5 minutes.
- Aggregates only; no image content in metrics or logs.

## 8. Name transliteration evaluation (`AI_ARCHITECTURE.md` §18)

### 8.1 Dataset (v1 target: 7,000 names)

- **Synthetic names only:** combinations of common given names and surnames from public frequency lists. No real guest lists.
- Coverage: names from every state and community (Hindu, Muslim, Christian, Sikh, Parsi, Jain, Buddhist, North-East), with initials, honorifics, double given names, compound and hyphenated surnames, short (2-letter) and long (≥ 40 characters) names, and spelling variants ("Mohd", "Md.", "Mohammad").
- **Directions:** Latin → each of the six Indic launch scripts (1,000 each); Indic → Latin (500); Indic → Indic between launch scripts (500).
- **Ground truth:** native speakers of each language list **every acceptable spelling**. Two annotators per language; a third resolves disagreements.

### 8.2 Metrics and release thresholds (v1)

| Metric | Devanagari (hi, mr), Gujarati, Bengali, Telugu | Tamil | Indic → Latin |
|---|---|---|---|
| Top-1 in the acceptable set | ≥ 92% | ≥ 85% (lossy script) | ≥ 90% |
| Character error rate vs the nearest acceptable form | ≤ 4% | ≤ 7% | ≤ 5% |
| `high`-confidence accuracy | ≥ 98% | ≥ 97% | ≥ 98% |
| Share of errors flagged `low` | ≥ 80% | ≥ 80% | ≥ 80% |
| Honorific mapping accuracy | 100% on the dictionary set | 100% | 100% |
| Latency p95 per name (CPU) | ≤ 50 ms; 1,000 names ≤ 60 s | same | same |

A language that misses a threshold still launches, but every result in that language is marked `low` so the host reviews it, and the dashboard shows "Please check the names in <language>".

### 8.3 Production monitoring

Host override rate per language and per direction (alert on a rise of more than 30% week over week), the share of `low` results, and job latency. Aggregates only; names are never logged.

## 9. Risk features evaluation (`AI_ARCHITECTURE.md` §19)

The goal is useful cases for the admin, not automatic action. Nothing here stops an event.

### 9.1 Datasets

| Set | Size | Contents |
|---|---|---|
| Sensitive-name positives | 600 | Bank, government, celebrity and brand names with misspellings, all 7 scripts, homoglyphs, spacing and leetspeak, in scam-like titles ("SBI KYC update camp") |
| Sensitive-name benign | 3,000 | Real-looking invitation titles with common surnames and given names that equal listed words, for example Modi, Gandhi, Kotak, Axis, Bharat, Lakshmi ("Bharat weds Pooja") |
| UPI name pairs | 2,000 | Matched pairs (initials, order swaps, script differences, honorifics, middle names) and mismatched pairs (different people, business names) |
| Scam text | 800 | Phishing and scam invitation texts (synthetic, modelled on public advisories) and 2,000 genuine invitation texts |
| Similar-case pairs | 500 | Near-duplicates of confirmed fraud texts and images vs unrelated genuine ones |
| Labelled cases (for optional ML) | Grows over time | Admin outcomes (stopped vs cleared) with their features, pseudonymised |

### 9.2 Metrics and thresholds (v1)

| Feature | Threshold |
|---|---|
| Sensitive-name match | Recall ≥ 95% on positives; false-positive rate ≤ 2% on benign titles |
| UPI name match | ROC AUC ≥ 0.97; mismatch flagged on ≤ 3% of matched pairs at the chosen threshold |
| Scam text rules | Recall ≥ 90%; false positives ≤ 1% on genuine texts |
| Similar-case match | Precision ≥ 95% at the chosen threshold |
| Fairness | False-positive rates across the 7 languages differ by ≤ 1 percentage point |

### 9.3 Optional ML gate

- Train and test with a **time-based split** (train on older cases, test on newer ones).
- Ship only if, against the rules-only score at the same admin workload (cases per day), it raises the share of stopped cases in the top of the Risk tab (precision at k) by at least 10% relative, with calibrated scores (expected calibration error ≤ 0.05).
- Re-check monthly for drift, and for false-positive parity across languages and regions. If it falls behind the rules, the flag goes off automatically and the admin is told.

### 9.4 Production monitoring

Cases opened per day, the share cleared vs stopped, time to admin decision, and reports on events that never reached the Risk tab (misses). Aggregates only.
