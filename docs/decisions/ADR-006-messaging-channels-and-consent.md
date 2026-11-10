# ADR-006: Messaging channels and consent

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 05, Agent 10, Agent 02, Agent 00

## Context

- Hosts share invitations over WhatsApp, SMS, email and other channels, sometimes in bulk.
- Research T-007 found:
  - WhatsApp requires opt-in from the recipient for the named business.
  - Meta classifies "invitation to a celebration" as *marketing*.
  - Templates are billed per message.
  - Automating personal WhatsApp is prohibited.
  - SMS needs TRAI DLT registration of the entity, header and templates.
  - Gmail, Yahoo and Outlook require SPF, DKIM, DMARC and one-click unsubscribe for bulk senders.

## Decision

1. **Default (R1): host-assisted sending.** The host sends from their own accounts, so the host is the sender and no platform consent issue arises. Options:
   - WhatsApp click-to-chat (`https://wa.me/<number>?text=<message with the guest's personal link>`), one tap per guest;
   - a bulk "send queue" UI that walks the host through guests one by one;
   - the native share sheet;
   - `sms:` links;
   - copy link;
   - downloadable QR code.

   Delivery status is recorded as "host marked sent" or "link opened".
2. **Platform email (R1)** covers transactional messages to platform users: receipts, verification, RSVP notifications to hosts. Invitation email to guests goes out only on the host's explicit action, from a dedicated subdomain. Requirements:
   - SPF, DKIM, DMARC alignment;
   - RFC 8058 one-click unsubscribe;
   - a suppression list;
   - per-host daily caps.
3. **Platform WhatsApp Business API (R2, optional, OD-14)** is used only for guests who have **opted in to messages from the platform**. The opt-in is a checkbox on the RSVP page naming the platform. Allowed messages are reminders and updates the guest asked for.
   - Initial unsolicited invitations are never sent through the platform's WhatsApp Business account (WABA).
   - Templates are category-governed, and costs are metered per tenant.
4. **SMS (R2)** goes through a DLT-registered provider:
   - registered headers and templates;
   - whitelisted URLs (the guest-link domain);
   - OTP templates for phone login.

   Invitation SMS through the platform follows the same consent rule as WhatsApp. The legal classification of host-initiated invitation SMS needs review (⚖).
5. **One consent and suppression registry** across channels:
   - per-recipient, per-channel status (opted-in, opted-out, bounced, complained), with the source and the notice version recorded;
   - every send path checks it;
   - a "stop" or "remove me" link on every invitation and message.
6. **Abuse safeguards on bulk tools:**
   - per-account daily caps;
   - host attestation ("these are people I know and am inviting");
   - duplicate-number detection;
   - burst throttling;
   - a link-report button on guest pages;
   - admin suspension.
7. **Provider adapters** sit behind a `MessagingChannel` interface. A worker queue handles each channel, with retries, a DLQ and delivery webhooks.

## Consequences

- R1 needs no WhatsApp Business account and no DLT registration, which reduces time to launch.
- Bulk automated invitations, a feature people will ask for, are deliberately limited for policy and legal reasons. The product should say so honestly.

## Amendment 1: owner decisions on sending (2026-11-10)

- **Launch channels.**
  - A fast tap queue for WhatsApp, Instagram DM and Messenger. Each guest gets a prepared message with their personal link, and the next guest opens automatically after each send.
  - **Email auto-send** for guests who have an email address.
  - No automatic sending from a host's personal WhatsApp, Instagram or Facebook account: those apps prohibit it, and the host's account could be banned.
- **Later options** (admin toggles): the platform WhatsApp Business API, and SMS (TRAI DLT).
- **Platform-originated messages:**
  - RSVP reminders are prepared by the platform and sent by the host's tap queue or by email.
  - Thank-you messages go only to guests who interacted, and by WhatsApp or email only if the guest ticked consent. Otherwise the thank-you is shown on the page.
- **Opt-out list:** not built now (owner decision; see ADR-009 Amendment 2). Consent for platform messages is still captured per message type.
