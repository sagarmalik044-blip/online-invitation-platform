# Analytics Event Catalogue (v1)

Owner: Agent 09. Status: **Proposed**. Date: 2026-11-08.

Baseline: ADR-012; FR-ANL-01..07; BR-20..23; ADR-009. The ingestion endpoint **rejects any event or property not listed here** (ADR-012 §2). Changes go through a PR reviewed by 09 (taxonomy) and 10 (privacy).

## Conventions

- **Name:** `object_action`, snake_case, past tense. **Version:** an integer, bumped on any breaking property change.
- **Envelope (all events):**
  - `event_id` (UUIDv7) and `name`, `version`
  - `occurred_at`, `received_at`
  - `anon_id` (consented clients only), `session_id`, `user_id?` (logged-in platform users only)
  - `tenant_id`, `request_id`
  - `surface` (`web` | `invite` | `admin` | `partner` | `server`)
  - `locale`, `device_class` (`mobile` | `tablet` | `desktop`), `in_app_browser?`, `tier?` (render tier)
  - `geo` (country, region, city; coarse, derived at ingestion; IP discarded)
  - `utm{source, medium, campaign, content, term}?`, `referrer_domain?`
  - `consent{analytics, marketing}`
- **Source:**
  - **S** = server-emitted from domain events (authoritative, never trusted from the client);
  - **C** = client;
  - **C→S** = client intent confirmed server-side.
- **PII class:**
  - **N0** = no personal data;
  - **N1** = pseudonymous IDs only (anon, user, guest or link IDs, never names, phones or emails);
  - **N2** = personal data. **N2 is never allowed in analytics.** Names, phones, emails, addresses, blessing text and media content are excluded by schema.
- **Consent category:**
  - **ESS** (essential/operational): server facts needed to run the product and its host-facing features. Recorded without analytics cookies and keyed to first-party IDs. The classification needs Agent 10 and legal confirmation.
  - **ANL**: requires analytics consent.
  - **MKT**: requires marketing consent (cookie-based attribution).
- **Guests:** events on `surface=invite` carry `guest_id` and `link_id`, and **never** an `anon_id` that persists across events. Guests are not profiled (ADR-009). Children's events (`event_child_flag=true`) emit only ESS events.

## A. Acquisition and marketplace

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `page_viewed` | 1 | C | `path_template`, `page_type` (home, category, template, landing, pricing…), `seo_page_id?` | N1 | ANL | 09 | Traffic, SEO dashboards |
| `homepage_viewed` | 1 | C | `variant?`, `tier` | N1 | ANL | 09 | Funnel F1 |
| `homepage_section_viewed` | 1 | C | `section` (hero…faq), `ms_visible` | N1 | ANL | 03 | Homepage engagement |
| `search_performed` | 1 | C | `query_hash`, `query_len`, `results_count`, `filters{}` | N1 | ANL | 09 | Search analytics (raw query text stored only in aggregated form, top queries with k ≥ 10) |
| `template_impression` | 1 | C | `template_id`, `list` (search, category, collection), `position` | N1 | ANL | 09 | Template performance (CTR) |
| `template_previewed` | 1 | C | `template_id`, `version`, `device_toggle`, `tier`, `duration_ms` | N1 | ANL | 09 | Template performance, funnel F1 |
| `template_selected` | 1 | C | `template_id`, `version`, `source` | N1 | ANL | 09 | Funnel F1 |
| `referral_link_clicked` | 1 | S | `referral_link_id`, `influencer_id`, `campaign_id?`, `landing_path` | N1 | ESS (click count), MKT (cookie stored) | 08/09 | Influencer analytics (clicks, uniques) |
| `cart_item_added` | 1 | C→S | `order_draft_id`, `product_id`, `price_version_id` | N1 | ANL | 08 | Funnel F1 |
| `coupon_applied` | 1 | S | `order_id`, `promotion_id`, `result` (accepted, rejected:reason), `discount_paise` | N1 | ESS | 08 | Promotions performance |
| `checkout_started` | 1 | S | `order_id`, `amount_paise`, `currency`, `attribution_id?` | N1 | ESS | 08 | Funnel F1 |
| `purchase_succeeded` | 1 | S | `order_id`, `items[{product_id, template_id?, price_paise}]`, `discount_paise`, `tax_paise`, `total_paise`, `attribution{influencer_id?, campaign_id?, utm?}`, `first_purchase` | N1 | ESS | 08 | Revenue, LTV, influencer, funnel F1 |
| `purchase_failed` | 1 | S | `order_id`, `stage` (gateway, verification, timeout), `error_code` | N1 | ESS | 08 | Payment failures KPI |
| `refund_processed` | 1 | S | `order_id`, `refund_id`, `amount_paise`, `reason_code` | N1 | ESS | 08 | Net revenue, refunds KPI |
| `user_registered` | 1 | S | `user_id`, `method` (email, google, phone), `attribution_id?` | N1 | ESS | 05 | Registrations, cohorts |
| `consent_updated` | 1 | S | `analytics`, `marketing`, `notice_version` | N1 | ESS | 10 | Consent rate |

## B. Host lifecycle

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `event_created` | 1 | S | `event_id`, `event_type`, `template_id`, `ceremony_count`, `child_flag` | N1 | ESS | 05 | Activation funnel F2 |
| `invitation_draft_saved` | 1 | S | `invitation_id`, `revision`, `source` (manual, ai_document, ai_chat) | N1 | ANL | 05 | Studio engagement (sampled 10%) |
| `invitation_published` | 1 | S | `invitation_id`, `version`, `republish` | N1 | ESS | 05 | Funnel F2 |
| `guest_import_started` | 1 | S | `batch_id`, `kind` (csv, xlsx, pdf, image, text), `rows_estimate` | N1 | ESS | 07 | AI operations |
| `guest_import_committed` | 1 | S | `batch_id`, `rows_committed`, `rows_skipped`, `ai_used`, `host_edit_rate` | N1 | ESS | 07 | AI ops, funnel F2 |
| `ai_task_completed` | 1 | S | `task`, `model_id`, `prompt_version`, `latency_ms`, `tokens_in/out`, `outcome` | N0 | ESS | 07 | AI cost and quality |
| `link_created` | 1 | S | `link_id`, `guest_id`, `invitation_version`, `kind` (guest, group, public) | N1 | ESS | 05 | Funnel F3 |
| `invitation_shared` | 1 | C→S | `link_id?`, `channel` (whatsapp_assisted, share_sheet, sms_link, email, copy, qr), `batch_id?` | N1 | ESS | 05 | Funnel F3 (sent) |
| `message_delivered` | 1 | S | `share_message_id`, `channel`, `status` (delivered, failed, bounced) | N1 | ESS | 05 | Delivery KPI (API channels) |
| `link_revoked` | 1 | S | `link_id`, `reason` (host, regenerate, abuse) | N1 | ESS | 05 | Ops |

## C. Guest runtime (`surface=invite`)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `invitation_opened` | 1 | C→S | `link_id`, `guest_id`, `first_open`, `in_app_browser`, `tier`, `bot=false` (bots filtered server-side) | N1 | ESS | 05 | Host "who opened", funnel F3 |
| `invitation_link_state_viewed` | 1 | S | `link_state` (revoked, expired, superseded, unknown) | N0 | ESS | 05 | Link permanence ops |
| `invitation_media_started` | 1 | C | `link_id`, `media` (audio, video, 3d) | N1 | ESS (host feature) | 04 | Host engagement |
| `rsvp_submitted` | 1 | S | `rsvp_id`, `guest_id`, `response` (yes, maybe, no), `party_size`, `ceremonies_count` | N1 | ESS | 05 | Funnel F3, host dashboard |
| `rsvp_changed` | 1 | S | `rsvp_id`, `from`, `to` | N1 | ESS | 05 | Host dashboard |
| `blessing_submitted` | 1 | S | `blessing_id`, `display` (public, anonymous, private) | N1 | ESS | 05 | Host dashboard |
| `gift_declared` | 1 | S | `gift_id`, `amount_paise`, `method` (upi_intent, upi_qr, copy_vpa), `verified=false` (G1) | N1 | ESS | 08 | Gift KPI (declared) |
| `gift_marked_received` | 1 | S | `gift_id` | N1 | ESS | 08 | Gift KPI (host-confirmed) |
| `guest_removed_self` | 1 | S | `event_id` (no guest ID retained after deletion) | N0 | ESS | 10 | Privacy ops |

## D. Gallery and media

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `media_uploaded` | 1 | S | `media_id`, `kind` (image, video), `bytes`, `uploader_role` (guest, host) | N1 | ESS | 05 | Gallery KPIs, storage cost |
| `media_moderated` | 1 | S | `media_id`, `decision` (approved, rejected, removed), `latency_s` | N1 | ESS | 05 | Moderation SLA |
| `media_reported` | 1 | S | `media_id`, `reason_code` | N1 | ESS | 10 | Trust & safety SLA |
| `gallery_viewed` | 1 | C | `event_id`, `items_seen` | N1 | ESS (host feature) | 05 | Gallery engagement |
| `media_liked` | 1 | S | `media_id` | N1 | ESS | 05 | Gallery engagement |
| `media_download_purchased` | 1 | S | `purchase_id`, `event_id`, `items`, `price_paise`, `revenue_share_rule_version_id` | N1 | ESS | 08 | Media sales KPI |

## E. Partner and finance

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `attribution_recorded` | 1 | S | `order_id`, `influencer_id`, `model` (last_valid_touch), `touch` (click, code), `window_days` | N1 | ESS | 08 | Influencer analytics |
| `commission_state_changed` | 1 | S | `commission_id`, `from`, `to`, `amount_paise` | N1 | ESS | 08 | Influencer earnings |
| `payout_state_changed` | 1 | S | `payout_request_id`, `from`, `to`, `amount_paise` | N1 | ESS | 08 | Finance |

## F. Performance and quality (sampled)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `web_vital_measured` | 1 | C | `metric` (LCP, INP, CLS, TTFB), `value`, `route_class`, `tier` | N0 | ESS (aggregate, non-identifying; Agent 10 to confirm) | 09/12 | CWV dashboard |
| `frame_stats_sampled` | 1 | C | `scene`, `refresh_hz_est`, `p50/p90/p99_ms`, `pct_on_time` | N0 | ESS (same) | 04/12 | 3D performance dashboard |
| `render_tier_fallback` | 1 | C | `from`, `to`, `reason` | N0 | ESS | 04 | 3D reliability |
| `client_error` | 1 | C | `error_code`, `route_class`, `request_id?` | N0 | ESS | 12 | Error monitoring (also sent to error tracker) |

## Mapping to the master prompt's list (§5.6)

The prompt's tracked events map to this catalogue as follows:

| Prompt item | Catalogue event |
|---|---|
| Homepage visits | `homepage_viewed` |
| Template impressions | `template_impression` |
| Template previews | `template_previewed` |
| Template selection | `template_selected` |
| Add-to-cart | `cart_item_added` |
| Checkout initiation | `checkout_started` |
| Successful / failed purchases | `purchase_succeeded`, `purchase_failed` |
| Coupon applications | `coupon_applied` |
| Referral attribution | `referral_link_clicked`, `attribution_recorded` |
| Registration | `user_registered` |
| Event creation | `event_created` |
| Guest imports | `guest_import_*` |
| Invitation sharing | `invitation_shared` |
| Invitation visits | `invitation_opened` |
| RSVP submissions | `rsvp_submitted` |
| Gift transactions | `gift_declared`, `gift_marked_received` |
| Media uploads | `media_uploaded` |
| Gallery engagement | `gallery_viewed`, `media_liked` |
| Media download purchases | `media_download_purchased` |

All of them are covered.
