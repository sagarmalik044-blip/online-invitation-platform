# Integration Status

Owner: Agent 00. Last updated: 2026-11-09.

Statuses: `not started`, `contract drafted`, `contract approved`, `implemented`, `integrated`, `verified`. A module only reaches `verified` after it meets the Definition of Done (Bible section 19).

## Existing Katha capabilities (reference implementation, to be migrated)

These exist in the current code. Being in the code does not mean they are verified against the new requirements. Each one is re-verified when it moves into the monorepo.

| Capability | In code | Unit tests | Verified against new requirements |
|---|---|---|---|
| Host email/password auth (NextAuth credentials, scrypt) | Yes | No | No |
| Events, invitations, publish | Yes | Partial (validation) | No |
| Guest CRM, paste-a-list import, CSV export | Yes | Partial (CSV helpers) | No |
| Per-guest token links (`?g=`), hashed + encrypted | Yes | Yes (crypto) | No (URL scheme under review, ADR-002) |
| RSVP | Yes | Partial (validation) | No |
| Wishes with moderation | Yes | No | No |
| Razorpay plan checkout, verify, webhook | Yes | Yes (signature) | No (settlement model under review, ADR-007) |
| Razorpay gifts | Yes | No | No (see ADR-008) |
| QR guest pass and check-in | Yes | No | No |
| Studio live preview + autosave | Yes | No | No |
| AI extraction (OpenAI + offline parser) | Yes | Yes (offline parser) | No |
| WhatsApp (wa.me + Cloud API), email (Resend) | Yes | No | No |
| Health endpoint, sitemap, robots, OG images, security headers | Yes | No | No |

## Target modules (from Bible section 7)

| # | Module | Owner | Contract | Status |
|---|---|---|---|---|
| 1 | Authentication | 05 (+10 review) | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 2 | User management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 3 | Tenant management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 4 | Template marketplace | 05 / 04 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 5 | Template rendering | 04 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 6 | Event management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 7 | Event customization | 05 / 04 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 8 | Guest management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 9 | Invitation generation (links) | 05 (+10 review) | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 10 | RSVP | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 11 | AI processing | 07 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 12 | Payments | 08 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 13 | Gifts and blessings | 08 / 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 14 | Media management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 15 | Event social experience | 05 / 04 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 16 | Media downloads | 08 / 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 17 | Influencer management | 05 / 08 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 18 | Affiliate attribution | 08 / 09 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 19 | Commission management | 08 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 20 | Payouts | 08 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 21 | Promotions | 08 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 22 | Notifications | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 23 | Analytics | 09 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 24 | SEO/GEO | 09 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 25 | Admin management | 05 / 04 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 26 | Support | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 27 | Audit logging | 05 (+10 review) | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |
| 28 | Feature management | 05 | contract drafted (`docs/backend/MODULE_SPECS.md`, `docs/api/ENDPOINT_CATALOGUE_R1.md`) | not started |

## Cross-module integration reviews

None yet. Each review is logged here with date, modules, contract versions, reviewer, and result.
