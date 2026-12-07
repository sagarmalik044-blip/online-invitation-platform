# Device and Browser Matrix

| | |
|---|---|
| Owner | Agent 11. Device-lab budget and accounts: Agent 12 with the business owner. |
| Status | Draft v0.2 (T-029, 2026-11-10; NFR-CP-01..03, NFR-FT-01..07, ADR-015, OWNER_DECISIONS S-04, L-15, L-16) |
| Rule | Emulation is a pre-check only. Release cells marked **M** (mandatory) need a physical device run with a recording. |

## 1. Reference devices (physical lab)

Buy or borrow one of each class. Record the exact model, OS, WebView/Chrome version and RAM in `tests/devices/inventory.md` at purchase.

| ID | Class | Example profile (indicative) | Display | Why |
|---|---|---|---|---|
| D1 | Low-end Android (Android Go class, 2-3 GB RAM, ~₹7-10k) | Android 12-14 Go edition, entry chipset | 60 Hz, HD+ | Typical guest phone for older relatives; validates the 2D/static tier and the 150 KB budget |
| D2 | Mid-range Android (4-6 GB RAM) | Android 14-15, mid chipset | 90-120 Hz | Most common host/guest device; `3d-low` tier |
| D3 | 120 Hz high-end Android | Recent flagship | 120 Hz LTPO | High-refresh frame pacing; `3d-high` |
| D4 | iPhone (older, still supported) | iOS 16/17 | 60 Hz | WebKit baseline; iOS in-app browser quirks |
| D5 | iPhone Pro (ProMotion) | Latest iOS | 120 Hz | WebKit high refresh |
| D6 | Standard laptop | Windows 11, integrated GPU | 60 Hz | Host studio, admin portal |
| D7 | High-refresh desktop | Discrete or modern iGPU + 144-165 Hz monitor | 144/165 Hz | NFR-FT-05 frame budget 6.1-6.9 ms |
| D8 | Tablet | iPad (current iPadOS) and one Android tablet | 60-120 Hz | Studio on tablet |

Phones D1-D5 each have a test SIM, and WhatsApp, Instagram, Facebook (with Messenger) and Telegram test accounts owned by the company, never personal accounts.

## 2. Browsers and in-app browsers

| Browser | Platforms | Versions | Priority |
|---|---|---|---|
| WhatsApp in-app browser | Android (WebView), iOS (SFSafariViewController/WKWebView) | Current app | **M**: primary guest entry point |
| Instagram in-app browser | Android, iOS | Current app | **M** |
| Facebook in-app browser (links opened from the Facebook app: feed, groups, comments) | Android, iOS | Current app | **M**: owner-approved guest entry point (S-04) |
| Messenger in-app browser (links opened from Messenger chats, including the tap queue) | Android, iOS | Current app | **M** |
| Telegram in-app browser | Android, iOS | Current app | **M** |
| Chrome | Android, Windows, macOS | Latest 2 | **M** |
| Safari | iOS, macOS | Latest 2 (iOS 15+ supported) | **M** |
| Samsung Internet | Android | Latest 2 | M for guest pages |
| Edge | Windows | Latest 2 | M for admin portal |
| Firefox | Windows, macOS | Latest 2 | Should |
| Android System WebView | Android 9+ | Bundled versions on D1-D3 | **M** (covered through in-app browsers) |

## 3. What to test on each surface

Legend:

- **M** = mandatory per release.
- **S** = per release if the area changed, otherwise monthly.
- **–** = not required.

| Area | D1 | D2 | D3 | D4 | D5 | D6 | D7 | D8 |
|---|---|---|---|---|---|---|---|---|
| Guest invitation in WhatsApp WebView: open, name, ceremonies, RSVP, blessing | M | M | S | M | S | – | – | – |
| Guest invitation in Instagram / Telegram WebViews | M | M | S | M | S | – | – | – |
| Guest invitation in the **Facebook** and **Messenger** in-app browsers: open, name, ceremonies (per-guest composition), RSVP, blessing, shagun, photo upload, report | M | M | S | M | S | – | – | – |
| Link-preview card in a WhatsApp chat (per-guest title and image) | M | M | – | M | – | S (WhatsApp Web) | – | – |
| Link-preview card in Messenger and on a Facebook post | M | – | – | M | – | S | – | – |
| Turnstile on RSVP, report, signup and login inside WhatsApp, Instagram, Facebook, Messenger and Telegram WebViews | M | M | S | M | S | – | – | – |
| Facebook Login: in Chrome and Safari, and inside the Facebook, Instagram and WhatsApp in-app browsers (works, or "open in browser" hand-off; email login always works) | M | S | – | M | S | M | – | – |
| Sticky language switcher (7 languages), glow once, reduced motion | M | M | S | M | S | M | S | S |
| Music after a tap; mute button in a bottom corner | M | M | S | M | S | S | – | – |
| Post-event promotional page (link after the lifetime ends) | S | M | – | M | – | S | – | – |
| Tap queue for WhatsApp, Instagram DM and Messenger (host side) | M | M | – | M | – | – | – | – |
| Tier selection: `static`/`2d` on D1, `3d-low` on D2, `3d-high` on D3/D5/D7; reduced motion forces `2d` | M | M | M | M | M | M | M | S |
| WebGL context loss: forced via `WEBGL_lose_context`, then 2D fallback without a blank screen | S | M | M | S | M | M | M | – |
| Homepage 3D hero frame pacing | – | M | M | – | M | M | M | S |
| Marketplace browse, filters, live preview, checkout (Cashfree sandbox and Razorpay test mode: UPI intent and card) | M | M | S | M | S | M | S | S |
| Host studio (preview update ≤ 300 ms) | – | S | – | – | – | M | S | M |
| Guest import review grid | – | S | – | – | – | M | – | S |
| Admin portal (MFA login, template workflow, pricing) | – | – | – | – | – | M | S | – |
| Shagun: UPI QR, copy UPI ID, UPI intent where supported, "goes to: {name}, verified" | M | M | S | M | S | – | – | – |
| Accessibility: TalkBack (D1/D2), VoiceOver (D4/D5), NVDA (D6) | M | S | – | M | – | M | – | – |
| Script rendering for all 7 launch languages (Latin, Devanagari, Gujarati, Bengali, Tamil, Telugu), transliterated and long names | M | S | – | M | – | S | – | – |

## 4. In-app browser checklist (per WebView, per release)

1. The link opens from a chat message, a status reply and a forwarded message.
2. Page renders with the guest's name. A slow network (3G profile via the lab router) shows the generic greeting first, then the name.
3. No reliance on third-party cookies; the session-less guest flow works.
4. `target=_blank` and external links: the Maps link opens the Maps app or browser; "Open in browser" hint shown where the WebView blocks something.
5. Music starts only after a tap (autoplay policy); the mute button sits in a bottom corner and is not covered by the WebView's own toolbar.
6. The add-to-calendar (`.ics`) download works, or falls back to a calendar URL.
7. File input for photo upload opens the camera and gallery picker; a rejected image shows the rule message.
8. Back button returns to the chat without a broken history state.
9. Copy-link and native share work, or degrade to a copy button.
10. No horizontal scroll at the device's real width. Safe-area insets respected.
11. The sticky language switcher stays visible while scrolling and is not hidden behind the WebView's top bar.
12. Turnstile completes on RSVP and report without a visible failure; if it fails, the retry path works.
13. Facebook in-app browser and Messenger specifically: the page opens from a post, a comment, a group and a Messenger chat; Facebook Login inside the Facebook app works or hands off to the browser; email login always works.
14. Host notices by web push (L-30), on the host's own devices: Chrome, Edge and Firefox on desktop and Android ask for permission only after the host taps "Notify me on this device"; Safari on macOS likewise; on iPhone and iPad web push works only from the Home Screen app (iOS 16.4 or later) and the button says so; in in-app browsers web push is not offered, and the in-app badge and the email still arrive.

## 5. Link-preview (unfurl) checks

Run for WhatsApp (Android, iOS, Web), Instagram DM, Facebook Messenger, Facebook posts, Telegram, X, LinkedIn, Slack and iMessage, using a fresh token per run, because crawlers cache aggressively.

| Check | Pass criteria |
|---|---|
| Title | "{first name}, you're invited to {event title}" (or the template's configured pattern), in the invitation's language and script (transliterated name where set), never empty; the admin-managed brand line is present when switched on |
| Image | 1200×630, under 300 KB, renders as a large card where supported and as a sensible crop in the square thumbnail |
| Privacy | No phone, email or full address in `og:*` tags; no token in `og:url` beyond the canonical link itself |
| Side effects | The crawler fetch does not mark the guest OPENED and does not count as a view |
| Timing | Initial HTML with OG tags served in < 1 s (crawler timeouts) |
| Cache busting | After a template change and republish, a new link shows the new image (version query parameter) |

Online debuggers (Facebook Sharing Debugger, opengraph.xyz) are a pre-check only. A WhatsApp card on a real phone is the pass condition (R1 exit X-2).

## 6. Shagun UPI checks (launch, OD-04)

The guest pays the host's UPI ID directly (QR or copied UPI ID). Run in the WhatsApp, Instagram, Facebook and Messenger WebViews.

| Check | Pass criteria |
|---|---|
| Verified payee | The page shows "goes to: {name}, verified" from the UPI name check; an unverified ID is never shown |
| QR and copy UPI ID | The QR scans in GPay, PhonePe, Paytm and BHIM; "copy UPI ID" copies the exact ID |
| Android intent (where offered): `upi://pay?pa=…&pn=…&am=…&cu=INR&tn=…` | The app chooser opens; amount and note prefilled |
| iOS WebViews | The intent may not open; QR and copy fallbacks are shown and work |
| Return path | After paying, the guest returns to the page and the shagun declaration completes |
| Encoding | Amount and note are encoded correctly, including notes in all 7 launch-language scripts |
| No platform funds flow | The network trace shows no platform payment endpoint is called for shagun |

## 7. Frame-rate measurement method

The aim is to measure real frame pacing, not to assume it (NFR-FT, ADR-015).

1. **Instrumentation.** A build flag enables a frame sampler in `packages/ui`.
   - It records `requestAnimationFrame` deltas during scripted scroll and interaction sequences, and long tasks (`PerformanceObserver` `longtask` / `long-animation-frame`).
   - It reports p50/p95/p99 frame time, the percentage of frames within budget, and dropped-frame bursts.
2. **Refresh rate.** The sampler infers the display refresh from the median rAF delta at idle and records it with every sample. Budgets are computed per detected rate: 16.7 / 11.1 / 8.3 / 6.9 / 6.1 ms.
3. **Scripts.** Fixed sequences:
   - homepage: hero idle 5 s, scroll to showcase at a constant speed, interact with the showcase for 10 s;
   - guest page: scroll the full page, open RSVP, submit.
   - On phones, the scrolls are driven by Android `adb shell input swipe` (D1-D3), or manually with the sampler on iOS (D4-D5).
4. **Tooling cross-check.**
   - Android: Chrome DevTools remote Performance panel and `adb shell dumpsys gfxinfo`.
   - iOS: Safari Web Inspector Timelines.
   - Desktop: the Chrome Performance panel with the frame-rendering-stats overlay.
5. **Pass criteria.**
   - D1 (2D tier): ≥ 95% of frames within 16.7 ms.
   - Others: ≥ 95% of frames within the detected-rate budget during the scripted sequence, and no long task > 50 ms during scroll (> 100 ms after load on D1).
6. **Thermal.** Each run is preceded by 2 minutes of idle and repeated 3 times. The median run is reported. The device temperature state is noted.
7. **RUM.** The same sampler runs at a 1% sample rate in production (consent permitting). It reports frame-time percentiles by tier and refresh rate to the observability stack, so regressions are visible between lab runs.
