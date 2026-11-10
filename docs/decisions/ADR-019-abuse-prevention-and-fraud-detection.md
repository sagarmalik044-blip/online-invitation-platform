# ADR-019: Abuse prevention and fraud detection

- Status: **Accepted** (owner decisions L-16..L-19; 2026-11-10)
- Date: 2026-11-10
- Deciders: business owner, Agents 00, 10 and 05

## Context

Shagun goes directly from guest to host by UPI, so a fake wedding invitation can be used to collect money. Invitations can also carry phishing links or malicious APKs (a known WhatsApp fraud pattern in India), spam, impersonation of banks, government or celebrities, and harassment through photos. The owner's constraints:

- genuine hosts must never be delayed or blocked;
- the system detects automatically, with no running cost for admin effort;
- **only the admin stops an event**;
- every threshold is admin-managed.

## Decision

1. **Prevention layers** (each admin-configurable):
   - **Uploads:** verified images only (magic-byte check, re-encode). No files or APKs.
   - **Upload-time photo scan:** an image classifier for nudity and violations, plus CSAM hash matching ⚖. A photo that fails is rejected with a clear message. Uncertain results go to a review queue.
   - **Links:** external links in invitation text are allowed only from an allow-list (for example Maps). Every link is safety-checked.
   - **UPI safety:**
     - The host's UPI payee name is verified and shown to guests ("goes to: <name>, verified").
     - Changing the UPI ID needs step-up re-authentication, then a 24 h cooling period and alerts on every channel.
     - New events get a gifting cool-down.
   - **Bots:** Cloudflare Turnstile on signup, login, RSVP and report forms, tested in WhatsApp, Instagram and Facebook WebViews.
   - **Smart soft limits:** crossing a threshold raises the risk score and alerts the admin. It never blocks a genuine host. Only bot-like speed is rate-limited at once.
   - **Reports:** a report button on every invitation and photo. A reported photo is hidden pending review by default (an admin toggle), within IT Rules timelines.

2. **Detection.** The `risk` module computes a score per account and per event from:
   - account age;
   - link and guest velocity;
   - sensitive names or keywords (bank, government, celebrity; the list is admin-managed);
   - a mismatch between the UPI payee name and the host name;
   - blocked or suspicious links;
   - report counts;
   - the Cloudflare bot score;
   - similarity to earlier confirmed fraud.

   The scoring is rules-based, with optional ML later. It runs in-house, so there is no per-check vendor cost.

3. **Response.**
   - Cases above a threshold appear in the admin **Risk tab** with evidence.
   - The admin can deep-investigate: a timeline, linked accounts, events, links, reports, payments, and similar cases, with an export.
   - The admin stops an event in one click (`events.suspend`). The system **never** suspends an event or delays links by itself.
   - Every action is audit-logged, and evidence is preserved for law-enforcement requests.

## Consequences

- There is a small false-negative window until an admin acts. This is accepted by the owner in exchange for zero friction for genuine hosts.
- Admin paging for high-risk cases is part of the on-call rota (owner + one person).
