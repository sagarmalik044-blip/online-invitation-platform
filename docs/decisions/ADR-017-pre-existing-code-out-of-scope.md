# ADR-017: Pre-existing code is out of scope; new build, no migration

- Status: **Accepted** (owner decision, 2026-11-09)
- Date: 2026-11-09
- Deciders: business owner (decision), Agent 00 (record and corrections)
- Supersedes: ADR-016. Withdraws ADR-002 §10 and Amendment 2, ADR-014 §5, and `docs/database/MIGRATION_PLAN.md`.

## Context

- The workspace already held other projects when this engagement started on 2026-11-08:
  - an existing invitation app, "Katha" (files dated 2026-10-25);
  - an older prototype, "Vivaah 3D" (`legacy/`, from 2026-09-24);
  - three unrelated games.
- The orchestrator assumed that Katha was this project's predecessor, without asking the owner. On that basis it planned migration, link compatibility and feature carry-over.
- The owner ordered a forensic review. `PROJECT_SCOPE_AUDIT.md` traced 16 Katha-derived elements (K-01..K-16), 1 Vivaah-derived rule (V-01), and requirements inferred from the guidance skill, the compliance research and the agents.
- The owner then decided that **Katha is out of scope.**

## Decision

1. **New build.** The Online Invitation & Event Experience Platform is designed and built new. The pre-existing Katha app and the Vivaah 3D prototype are:
   - not predecessors;
   - not reference implementations;
   - not migration sources;
   - not sources of requirements.
2. **No compatibility obligations.** There are no earlier users, customers, links, data, prices or promises to honour:
   - one link token format;
   - no legacy redirects;
   - no password or data migration;
   - no grandfathering.
3. **Katha-derived requirements are withdrawn:**
   - brand name;
   - check-in and QR passes;
   - guest sides, plus-ones, meal and party size;
   - guest caps and watermark as plan mechanics;
   - design language as baseline;
   - pilot templates;
   - event-type list;
   - English + Hindi default;
   - hotfix bundle as project work;
   - Razorpay as a given vendor.

   Each item is listed as withdrawn in `docs/product/PROPOSED_ADDITIONS.md`. The owner can re-add any of them as a new requirement.
4. **Inferred requirements need approval.** Requirements that did not come from the master prompt or from the owner carry a source tag (`INFERRED-SKILL`, `INFERRED-RESEARCH`, `INFERRED-AGENT`). Each one waits for an explicit approve or reject in `PROPOSED_ADDITIONS.md` (OD-24).
5. **Provenance markers:**
   - Functional requirements carry a Source column.
   - Business rules keep their Status column (CONFIRMED = stated in the prompt).
   - Non-functional targets stay labelled PROPOSED.
   - ADRs record engineering decisions made under the authority the prompt delegates.
6. **Technical knowledge stays generic.** Lessons from the audit (for example: URL fields must be `https:`-only, CSV exports must neutralise formulas, the client IP must come from the trusted edge header) remain as generic security controls. They no longer cite Katha defects.
7. **Pre-existing files are not modified by this project.** Where the Katha code lives is open decision B-05.

## Consequences

- The roadmap no longer contains migration work. Phase 5 starts with a fresh monorepo scaffold.
- The gift requirement is restated as the owner approved it: a configurable platform commission through compliant settlement. The staged G1/G2 model is a *proposed* compliance path (OD-04).
- The new owner decisions are OD-23 (payment vendor) and OD-24 (inferred requirements). OD-02 and OD-10 are redefined without reference to Katha, and OD-17 is withdrawn.
- The orchestrator now confirms the scope of any pre-existing code with the owner before building on it.
