# ADR-011: AI gateway and human-in-the-loop processing

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 07, Agent 02, Agent 10, Agent 00

## Context

- The requirements call for:
  - guest extraction from CSV, XLSX, PDF and images;
  - normalization, dedupe and uncertainty flags;
  - conversational form filling;
  - mandatory human approval before anything is committed;
  - AI that never initiates or modifies payments.

## Decision

1. **AI gateway module** (`packages/core/src/modules/ai`) with provider adapters.
   - Default provider: Anthropic Claude, with the models set in config. Proposed defaults: `claude-sonnet-5-5` for document and image extraction and conversation, `claude-haiku-5-5` for cheap classification.
   - An OpenAI adapter is available as an alternative. The provider and model are admin configuration, not code.
2. **Deterministic first, AI second.**
   - CSV and XLSX are parsed deterministically (exceljs, a CSV parser) with column mapping.
   - The model is used only for messy inputs: PDFs without a table structure, images, free text, and column-mapping suggestions.
   - Phone numbers are always normalized by `libphonenumber-js` (default region IN, E.164), never by the model.
3. **Structured output only.** Every call has a zod schema with per-field confidence and source span or page. Invalid output is rejected and retried once, then shown to the host as "needs review".
4. **Staging, never direct writes.**
   - Results land in `import_batches` / `import_rows` with status, issues and confidence.
   - The host reviews, edits, merges duplicates and approves.
   - Only then does the guest module commit rows, in one transaction with a dedupe check.
5. **Prompt-injection posture.**
   - Uploaded documents are wrapped and labelled as untrusted data.
   - The model has no tools that write or read other data.
   - Outputs are data, never instructions.
   - Generated public text, such as invitation wording, goes through the same review step.
6. **Privacy.**
   - Show an explicit notice before upload ("this file will be processed by our AI provider").
   - Send the minimum fields.
   - Use providers' zero-retention or no-training settings where available. Record the processor in the DPDP register (ADR-009).
   - No guest data in prompts for marketing or analytics.
7. **Hard isolation from money.**
   - `modules/ai` cannot import payments, orders, ledger, promotions, commissions or payouts. `dependency-cruiser` enforces this.
   - AI conversational tools are limited to form-field suggestions on the client.
8. **Cost and abuse controls.**
   - Per-account daily quotas, file size and page caps, and per-request token caps.
   - AI jobs run in the worker queue with timeouts.
   - Spend is metered per tenant.
9. **Evaluation.** A versioned golden set of sample guest lists (CSV, XLSX, scanned PDF, WhatsApp screenshot, Devanagari, Hinglish) with expected outputs. A model or prompt change must not regress precision or recall on that set.

## Consequences

- The import UX becomes a review grid. That costs a little more host effort, and it prevents silent bad data.
- Model IDs and prompts are versioned configuration, so a model upgrade is a config change plus an evaluation run.

## Amendment 1: new AI tasks (2026-11-10)

- **Image moderation at upload** (ADR-010 A2, ADR-019). In the near-free stage this is a self-hosted open model on CPU, with a cloud API as an option later. Thresholds are admin-set; false positives can be appealed to the admin.
- **Name transliteration** into the 7 launch languages (en, hi, mr, gu, bn, ta, te). The host can override any result.
- **Optional ML features for risk scoring** (ADR-019). Rules come first; models are added only with an evaluation set.
- Each task gets a golden dataset and release thresholds (`docs/ai/AI_EVALUATION.md`).
