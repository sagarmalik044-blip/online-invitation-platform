# Analytics Event Catalogue (v1)

Owner: Agent 09. Status: **Proposed**, revised in T-029 (2026-11-10). Date: 2026-11-08.

Baseline: ADR-012 (Amendments 1-2); ADR-018, ADR-019, ADR-020; FR-ANL-01..07; BR-20..23; ADR-009 (Amendment 2); owner decisions L-1..L-23. The ingestion endpoint **rejects any event or property not listed here** (ADR-012 §2). Changes go through a PR reviewed by 09 (taxonomy) and 10 (privacy).

**Pre-freeze note.** No event has been emitted yet, so the T-029 changes edit v1 definitions in place. After launch, any breaking property change bumps the version.

## Conventions

- **Name:** `object_action`, snake_case, past tense. **Version:** an integer, bumped on any breaking property change.
- **Envelope (all events):**
  - `event_id` (UUIDv7) and `name`, `version`
  - `occurred_at`, `received_at`
  - `anon_id` (consented clients only), `session_id`, `user_id?` (logged-in platform users only)
  - `tenant_id`, `request_id`
  - `surface` (`web` | `invite` | `admin` | `partner` | `server`)
  - `locale` (one of the enabled languages), `device_class` (`mobile` | `tablet` | `desktop`), `in_app_browser?` (`whatsapp` | `instagram` | `facebook` | `messenger` | `telegram` | `other`), `tier?` (render tier)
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
  - **N2** = personal data. **N2 is never allowed in analytics.** Names, phones, emails, addresses, PAN, bank or UPI details, social handles, blessing text, report text and media content are excluded by schema.
- **Consent category:**
  - **ESS** (essential/operational): server facts needed to run the product and its host-facing features. Recorded without analytics cookies and keyed to first-party IDs. The classification needs Agent 10 and legal confirmation.
  - **ESS-AGG**: an aggregate counter. The event carries no `anon_id`, `user_id`, `guest_id` or `link_id`, only the listed properties. Used on the invite host for UI counters such as hook impressions.
  - **ANL**: requires analytics consent.
  - **MKT**: requires marketing consent (cookie-based attribution, ads profiling).
- **Guests:** events on `surface=invite` carry `guest_id` and `link_id` (except ESS-AGG events), and **never** an `anon_id` that persists across events. A guest is profiled only as an adult with their own consent (ANALYTICS_ARCHITECTURE §2.1).
- **Children:** events with `event_child_flag=true`, or about a guest the host marked as a child, emit only ESS and ESS-AGG events. No profiling or ads based on a child's data (L-9).

## A. Acquisition and marketplace

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `page_viewed` | 1 | C | `path_template`, `page_type` (home, category, template, landing, pricing…), `seo_page_id?` | N1 | ANL | 09 | Traffic, SEO dashboards |
| `homepage_viewed` | 1 | C | `variant?`, `tier` | N1 | ANL | 09 | Funnel F1 |
| `homepage_section_viewed` | 1 | C | `section` (hero…faq), `ms_visible` | N1 | ANL | 03 | Homepage engagement |
| `search_performed` | 1 | C | `query_hash`, `query_len`, `results_count`, `filters{}` | N1 | ANL | 09 | Search analytics (raw query text stored only in aggregated form, top queries with k ≥ 10) |
| `template_impression` | 1 | C | `template_id`, `list` (search, category, collection, promo), `position` | N1 | ANL | 09 | Template performance (CTR) |
| `template_previewed` | 1 | C | `template_id`, `version`, `device_toggle`, `tier`, `duration_ms` | N1 | ANL | 09 | Template performance, funnel F1 |
| `template_selected` | 1 | C | `template_id`, `version`, `source` (marketplace, promo_funnel, hook) | N1 | ANL | 09 | Funnel F1, promo funnel |
| `referral_link_clicked` | 1 | S | `referral_link_id`, `influencer_id`, `campaign_id?`, `landing_path` | N1 | ESS (click count), MKT (cookie stored) | 08/09 | Influencer analytics (clicks, uniques) |
| `cart_item_added` | 1 | C→S | `order_draft_id`, `product_id`, `price_version_id` | N1 | ANL | 08 | Funnel F1 |
| `coupon_applied` | 1 | S | `order_id`, `promotion_id`, `code_kind` (coupon, promo, influencer, referral, guest_offer), `result` (accepted, rejected:reason), `discount_paise` | N1 | ESS | 08 | Promotions performance |
| `checkout_started` | 1 | S | `order_id`, `amount_paise`, `currency`, `attribution_id?`, `provider` (cashfree, razorpay, payu) | N1 | ESS | 08 | Funnel F1, gateway mix |
| `purchase_succeeded` | 1 | S | `order_id`, `items[{product_id, product_kind (template, photo_download), template_id?, price_paise}]`, `discount_paise`, `tax_paise`, `total_paise`, `provider`, `method`, `attribution{influencer_id?, campaign_id?, utm?}`, `growth_ref?`, `first_purchase` | N1 | ESS | 08 | Revenue, LTV, influencer, funnel F1, growth |
| `purchase_failed` | 1 | S | `order_id`, `stage` (gateway, verification, timeout), `provider`, `method`, `error_code` | N1 | ESS | 08 | Payment failures KPI, gateway health |
| `refund_processed` | 1 | S | `order_id`, `refund_id`, `amount_paise`, `reason_code`, `provider` (always the original gateway) | N1 | ESS | 08 | Net revenue, refunds KPI |
| `user_registered` | 1 | S | `user_id`, `realm` (customer, partner), `method` (email_password, email_link, facebook, google, phone_otp), `attribution_id?` | N1 | ESS | 05 | Registrations, cohorts. `google` and `phone_otp` occur only if the admin enables them (not at launch). |
| `consent_updated` | 1 | S | `analytics`, `marketing`, `adult_affirmed?`, `notice_version`, `surface` | N1 | ESS | 10 | Consent rate |

## B. Host lifecycle

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `event_created` | 1 | S | `event_id`, `event_type`, `template_id`, `ceremony_count`, `child_flag`, `parental_consent` | N1 | ESS | 05 | Activation funnel F2 |
| `invitation_draft_saved` | 1 | S | `invitation_id`, `revision`, `source` (manual, ai_document, ai_chat) | N1 | ANL | 05 | Studio engagement (sampled 10%) |
| `invitation_published` | 1 | S | `invitation_id`, `version`, `republish` | N1 | ESS | 05 | Funnel F2 |
| `guest_import_started` | 1 | S | `batch_id`, `kind` (csv, xlsx, pdf, image, text), `rows_estimate` | N1 | ESS | 07 | AI operations |
| `guest_import_committed` | 1 | S | `batch_id`, `rows_committed`, `rows_skipped`, `ai_used`, `host_edit_rate` | N1 | ESS | 07 | AI ops, funnel F2 |
| `ai_task_completed` | 1 | S | `task` (incl. `moderate.image`, `transliterate.name`, `risk.features`), `model_id`, `prompt_version?`, `latency_ms`, `tokens_in/out?`, `outcome` | N0 | ESS | 07 | AI cost and quality |
| `link_created` | 1 | S | `link_id`, `guest_id`, `invitation_version`, `kind` (guest, group, public), `ceremonies_count` | N1 | ESS | 05 | Funnel F3 |
| `invitation_shared` | 1 | C→S | `link_id?`, `channel` (whatsapp_tap, instagram_dm_tap, messenger_tap, email_auto, share_sheet, copy, qr), `queue_id?`, `position?`, `kind` (invite, reminder) | N1 | ESS | 05 | Funnel F3 (sent), tap-queue KPIs |
| `message_delivered` | 1 | S | `share_message_id`, `channel` (email), `status` (delivered, failed, bounced) | N1 | ESS | 05 | Delivery KPI (platform-sent channels) |
| `link_revoked` | 1 | S | `link_id`, `reason` (host, regenerate, abuse) | N1 | ESS | 05 | Ops |
| `transliteration_overridden` | 1 | S | `event_id`, `language`, `previous_source` (engine, llm), `previous_confidence` | N1 | ESS | 04/07 | Transliteration quality (AI_EVALUATION §8.3) |
| `cohost_invited` / `cohost_joined` / `cohost_removed` | 1 | S | `event_id`, `cohost_user_id?`, `permissions[]` | N1 | ESS | 05 | Co-host adoption |

## C. Guest runtime (`surface=invite`)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `invitation_opened` | 1 | C→S | `link_id`, `guest_id`, `first_open`, `in_app_browser`, `tier`, `sections_count`, `bot=false` (bots filtered server-side) | N1 | ESS | 05 | Host "who opened", funnel F3 |
| `invitation_link_state_viewed` | 1 | S | `link_state` (revoked, superseded, promo, suspended, unknown) | N0 | ESS | 05 | Link permanence ops |
| `invitation_media_started` | 1 | C | `link_id`, `media` (audio, 3d) | N1 | ESS (host feature) | 04 | Host engagement. No video at launch. |
| `rsvp_submitted` | 1 | S | `rsvp_id`, `guest_id`, `response` (yes, maybe, no), `ceremonies_count`, `after_reminder` | N1 | ESS | 05 | Funnel F3, host dashboard, reminder uplift |
| `rsvp_changed` | 1 | S | `rsvp_id`, `from`, `to` | N1 | ESS | 05 | Host dashboard |
| `blessing_submitted` | 1 | S | `blessing_id`, `display` (public, anonymous, private) | N1 | ESS | 05 | Host dashboard |
| `gift_declared` | 1 | S | `gift_id`, `amount_paise`, `method` (upi_qr, upi_id_copied, upi_app), `verified=false` | N1 | ESS | 08 | Shagun KPI (declared). Platform fee: none. |
| `gift_marked_received` | 1 | S | `gift_id`, `result` (received, not_received) | N1 | ESS | 08 | Shagun ledger (host-confirmed) |

`guest_removed_self` is withdrawn: the guest opt-out ("remove me") list is not built at launch (S-06, ADR-009 Amendment 2). Rights requests go through the privacy workflow.

## D. Gallery and media

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `media_uploaded` | 1 | S | `media_id`, `kind` (image; `video` only behind the later flag), `bytes`, `uploader_role` (guest, host) | N1 | ESS | 05 | Gallery KPIs, storage cost |
| `media_moderated` | 1 | S | `media_id`, `decision` (approved, rejected, removed), `by` (host, admin), `latency_s` | N1 | ESS | 05 | Host moderation SLA |
| `media_reported` | 1 | S | Retired: use `content_reported` with `target_type=media` | n/a | n/a | 10 | n/a |
| `gallery_viewed` | 1 | C | `event_id`, `items_seen` | N1 | ESS (host feature) | 05 | Gallery engagement |
| `media_liked` | 1 | S | `media_id` | N1 | ESS | 05 | Gallery engagement |
| `media_download_purchased` | 1 | S | `purchase_id`, `event_id`, `items`, `price_paise`, `attribution_id?` | N1 | ESS | 08 | Photo download sales KPI (all revenue to the platform; influencer commission only for referred hosts) |

## E. Partner and finance

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `attribution_recorded` | 1 | S | `order_id`, `influencer_id`, `model` (last_valid_touch), `touch` (click, code), `window_days`, `product_kind` (template, photo_download) | N1 | ESS | 08 | Influencer analytics |
| `commission_state_changed` | 1 | S | `commission_id`, `from`, `to`, `amount_paise`, `rule_version_id` | N1 | ESS | 08 | Influencer earnings |
| `payout_state_changed` | 1 | S | `payout_request_id`, `from`, `to`, `amount_paise`, `fee_paise`, `tds_paise`, `mode` (auto, manual), `provider` | N1 | ESS | 08 | Finance, influencer payouts |

## F. Performance and quality (sampled)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `web_vital_measured` | 1 | C | `metric` (LCP, INP, CLS, TTFB), `value`, `route_class`, `tier` | N0 | ESS (aggregate, non-identifying; Agent 10 to confirm) | 09/12 | CWV dashboard |
| `frame_stats_sampled` | 1 | C | `scene`, `refresh_hz_est`, `p50/p90/p99_ms`, `pct_on_time` | N0 | ESS (same) | 04/12 | 3D performance dashboard |
| `render_tier_fallback` | 1 | C | `from`, `to`, `reason` | N0 | ESS | 04 | 3D reliability |
| `section_composition_fallback` | 1 | C | `template_version`, `section_type`, `reason` (chunk_failed, scene_failed, timeout) | N0 | ESS-AGG | 04 | Per-guest composition reliability |
| `client_error` | 1 | C | `error_code`, `route_class`, `request_id?` | N0 | ESS | 12 | Error monitoring (also sent to error tracker) |

## G. Growth: hooks and the post-event promo page (ADR-018)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `hook_impression` | 1 | C | `hook_id`, `placement` (preview_card_brand, post_rsvp_cta, post_gift_cta, footer_brand, gallery_brand, guest_offer, or a new placement), `variant_id`, `experiment_id?`, `language` | N0 | ESS-AGG on `invite`; ANL with IDs on `web` | 09 | Hook CTR, experiments |
| `hook_clicked` | 1 | C | same as `hook_impression`, plus `growth_ref` (opaque) | N0 | ESS-AGG on `invite`; ANL with IDs on `web` | 09 | Hook CTR, experiments |
| `promo_page_viewed` | 1 | S | `promo_page_id`, `page_version`, `variant_id`, `language`, `entry` (expired_link, direct), `interacted_guest` | N0 | ESS-AGG | 09 | Promo funnel step 1 |
| `promo_cta_clicked` | 1 | C | `promo_page_id`, `page_version`, `variant_id`, `block_type`, `growth_ref` | N0 | ESS-AGG | 09 | Promo funnel step 2 |
| `promo_funnel_step_reached` | 1 | S | `growth_ref`, `step` (template_chosen, customised, checkout_started) | N1 | ESS | 09 | Promo funnel steps 3-5 |
| `growth_conversion_recorded` | 1 | S | `order_id`, `growth_ref`, `hook_id?`, `variant_id?`, `promo_page_id?`, `origin_event_id` | N1 | ESS | 05/09 | Hook and promo conversion, experiments |
| `host_reward_credited` | 1 | S | `credit_id`, `host_user_id`, `amount_paise`, `origin_order_id` | N1 | ESS | 05 | Guest-offer programme (closed-loop credit) |
| `thank_you_dispatched` | 1 | S | `dispatch_id`, `event_id`, `link_id`, `trigger` (shagun, photo_upload, social), `channel` (page, whatsapp, email), `consented` (true for message channels) | N1 | ESS | 05 | Thank-you KPI (L-4) |
| `thank_you_viewed` | 1 | C→S | `dispatch_id`, `link_id` | N1 | ESS | 05 | Thank-you KPI |

Funnel definition: `promo_page_viewed` → `promo_cta_clicked` → `promo_funnel_step_reached` (template_chosen → customised → checkout_started) → `purchase_succeeded` with `growth_ref`.

## H. Experience: language, music, sending, reminders

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `language_switched` | 1 | C | `from`, `to`, `surface`, `page_type`, `during_glow` (true if within the visit-start glow) | N0 | ESS-AGG on `invite`; ANL on `web`/`partner` | 04/09 | Language usage, switcher effectiveness |
| `music_muted` | 1 | C | `action` (muted, unmuted), `track_id`, `ms_since_start` | N0 | ESS-AGG | 04 | Mute rate per track and template |
| `tap_queue_started` | 1 | C→S | `queue_id`, `event_id`, `channel` (whatsapp, instagram_dm, messenger), `kind` (invite, reminder), `queue_size` | N1 | ESS | 05 | Sending speed |
| `tap_queue_item_actioned` | 1 | C→S | `queue_id`, `link_id`, `action` (sent, skipped, undone, copied), `ms_since_previous` | N1 | ESS | 05 | Tap-queue sends, speed (sends per minute) |
| `tap_queue_completed` | 1 | C→S | `queue_id`, `sent`, `skipped`, `duration_s` | N1 | ESS | 05 | Completion rate |
| `email_batch_sent` | 1 | S | `batch_id`, `event_id`, `kind` (invite, reminder), `recipients` | N1 | ESS | 05 | Email auto-send volume |
| `reminder_scheduled` | 1 | S | `reminder_schedule_id`, `event_id`, `channel` (tap_queue, email), `target_count`, `scheduled_for` | N1 | ESS | 05 | Reminders |
| `reminder_sent` | 1 | S | `reminder_schedule_id`, `link_id`, `channel` | N1 | ESS | 05 | Reminder → RSVP uplift |

## I. Trust and safety (ADR-019)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `media_scan_completed` | 1 | S | `media_id`, `decision` (accepted, review, rejected), `top_class?`, `model_version`, `threshold_version`, `latency_ms`, `child_event` | N1 | ESS | 07/10 | Moderation rates, latency |
| `moderation_appeal_submitted` | 1 | S | `appeal_id`, `media_id`, `uploader_role` | N1 | ESS | 10 | Appeal volume |
| `moderation_appeal_resolved` | 1 | S | `appeal_id`, `outcome` (overturned, upheld), `latency_min` | N1 | ESS | 10 | False-positive rate (AI_EVALUATION §7.3) |
| `content_reported` | 1 | S | `report_id`, `target_type` (invitation, media, blessing), `category` (admin-managed code), `surface` | N1 | ESS | 10 | Reports KPI, IT Rules SLA |
| `reported_content_hidden` | 1 | S | `report_id`, `target_type`, `hidden_by` (default_toggle, admin) | N1 | ESS | 10 | Hide-pending-review rate |
| `takedown_actioned` | 1 | S | `report_id`, `action` (removed, restored, rejected), `sla_met`, `latency_min` | N1 | ESS | 10 | SLA compliance |
| `bot_check_completed` | 1 | S | `form` (signup, login, rsvp, report), `outcome` (pass, fail, error), `in_app_browser` | N0 | ESS-AGG | 10 | Turnstile pass rates in WebViews (L-16) |
| `soft_limit_crossed` | 1 | S | `rule_id`, `subject_type` (account, event), `effect` (score_raised, bot_rate_limited) | N1 | ESS | 10 | Soft-limit tuning (L-17) |
| `risk_signal_raised` | 1 | S | `signal_code`, `subject_type`, `subject_id`, `weight` | N1 | ESS | 10 | Signal frequency, investigation |
| `risk_case_opened` | 1 | S | `case_id`, `subject_type`, `subject_id`, `score`, `band`, `signal_codes[]` | N1 | ESS | 10 | Risk tab volume |
| `risk_case_state_changed` | 1 | S | `case_id`, `from`, `to` (open, watching, cleared, stopped), `actor_role` | N1 | ESS | 10 | Case outcomes, time to decision |
| `event_stopped_by_admin` | 1 | S | `event_id`, `case_id?`, `reason_code` | N1 | ESS | 10 | Admin stops (the system never stops an event) |
| `upi_payee_verified` | 1 | S | `event_id`, `result` (verified, name_mismatch, failed), `is_change` | N1 | ESS | 08 | Payee safety |

CSAM hash matches are **not** analytics events. They are recorded only in the restricted trust-safety incident log.

## J. Payments operations (OD-23, R-2)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `gateway_health_changed` | 1 | S | `provider`, `method?`, `status` (healthy, degraded, down), `success_rate_15m`, `p95_ms` | N0 | ESS | 08 | Gateway dashboard |
| `gateway_switched` | 1 | S | `scope` (checkout, payouts), `method?`, `from_provider`, `to_provider`, `mode` (maker_checker, kill_switch, auto_failover, failback), `request_id?` | N0 | ESS | 08 | Switch and failover log |
| `kill_switch_reviewed` | 1 | S | `request_id`, `review_latency_h`, `outcome` (confirmed, reverted) | N0 | ESS | 08 | 24 h review compliance |

## K. Influencers: signup, verification and payout (ADR-020)

| Event | v | Src | Key properties | PII | Consent | Owner | Used by |
|---|---|---|---|---|---|---|---|
| `influencer_signed_up` | 1 | S | `influencer_id`, `method` (email_password, email_link, facebook), `social_platforms[]` (instagram, facebook, youtube, other; no handles), `referred_by_influencer_id?` | N1 | ESS | 05/08 | Signup funnel |
| `influencer_first_share` | 1 | S | `influencer_id`, `ms_since_signup`, `channel` (link, code, qr) | N1 | ESS | 09 | Time to first promotion |
| `influencer_verification_started` | 1 | S | `verification_id`, `influencer_id`, `instrument` (bank, upi) | N1 | ESS | 08 | Verification funnel |
| `influencer_verification_completed` | 1 | S | `verification_id`, `status` (AUTO_APPROVED, MISMATCH, APPROVED, REJECTED), `checks{pan, account_name, pan_bank_match, duplicate, self_referral}` (pass, fail, error each), `latency_s` | N1 | ESS | 08/10 | Auto-approval rate, mismatch volume |
| `influencer_mismatch_resolved` | 1 | S | `verification_id`, `outcome` (approved, rejected, details_requested), `latency_h` | N1 | ESS | 08 | Mismatch tab workload |
| `payout_proof_bundle_created` | 1 | S | `payout_request_id`, `all_checks_passed`, `failed_checks[]`, `mode` (auto, manual) | N1 | ESS | 08 | Payout automation rate |
| `collab_submission_state_changed` | 1 | S | `submission_id`, `campaign_id`, `from`, `to` | N1 | ESS | 09 | Collaboration campaigns |

Payout states and amounts use `payout_state_changed` (section E).

## Mapping to the master prompt's list (§5.6) and the owner decisions

| Item | Catalogue event |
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
| Invitation sharing | `invitation_shared`, `tap_queue_*`, `email_batch_sent` |
| Invitation visits | `invitation_opened` |
| RSVP submissions | `rsvp_submitted` |
| Gift transactions (shagun ledger) | `gift_declared`, `gift_marked_received` |
| Media uploads | `media_uploaded`, `media_scan_completed` |
| Gallery engagement | `gallery_viewed`, `media_liked` |
| Media download purchases | `media_download_purchased` |
| Hooks (GH-1) | `hook_impression`, `hook_clicked`, `growth_conversion_recorded`, `host_reward_credited` |
| Promo page funnel (L-1) | `promo_page_viewed`, `promo_cta_clicked`, `promo_funnel_step_reached`, `purchase_succeeded.growth_ref` |
| Language switch (OD-10a) | `language_switched` |
| Mute (L-5) | `music_muted` |
| Tap-queue sends (L-7) | `tap_queue_started`, `tap_queue_item_actioned`, `tap_queue_completed` |
| Reminders (L-20) | `reminder_scheduled`, `reminder_sent`, `rsvp_submitted.after_reminder` |
| Thank-you (L-4) | `thank_you_dispatched`, `thank_you_viewed` |
| Moderation rejects and appeals (L-19) | `media_scan_completed`, `moderation_appeal_*` |
| Reports (L-10) | `content_reported`, `reported_content_hidden`, `takedown_actioned` |
| Risk cases (L-18) | `risk_signal_raised`, `risk_case_opened`, `risk_case_state_changed`, `event_stopped_by_admin` |
| Gateway switch (OD-23) | `gateway_health_changed`, `gateway_switched`, `kill_switch_reviewed` |
| Influencer signup, verification, payout (L-12..L-14) | `influencer_signed_up`, `influencer_verification_*`, `influencer_mismatch_resolved`, `payout_proof_bundle_created`, `payout_state_changed` |

All of them are covered.
