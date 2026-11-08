# Katha — the living invitation for every celebration

> **Every celebration has a story.**

Katha is a complete invitation platform for Indian celebrations: weddings, nikah, engagements, birthdays, anniversaries, baby showers, housewarmings, corporate evenings and everything in between. It replaces the forwarded JPEG, the “FINAL_final_v3” spreadsheet and the midnight “what time is dinner?” messages with one living link and a calm host studio.

This is an original product and codebase. It is not a clone of Joy Invite, and it does not use Joy Invite templates or assets. See [`docs/joy-invite-teardown.md`](docs/joy-invite-teardown.md) for the competitive research that informed it.

---

## What is included

| Area | What ships today |
| --- | --- |
| Public invitation | Eight original editorial designs, bilingual content, story, hosts, schedule, dress code, venue map, countdown, add-to-calendar |
| Guest Lens | A private, tokenised link for every guest: their name, plus-one allowance, meal choice, RSVP state and guest pass |
| RSVP | Attending / maybe / declined, party size, meal preference, note, deadline enforcement, duplicate-safe guest matching |
| Guest CRM | Add, edit, remove, search, filter by side/status, groups, plus-ones, meals, notes, paste-a-list import and CSV export |
| Wishes | Guest wish wall with host moderation before anything appears in public |
| Gifting | Razorpay order creation, signature verification, webhook handling and clearly labelled demo mode |
| Check-in | Searchable door desk, QR guest passes, manual pass codes, one-tap check-in/undo and a printable roster |
| Host studio | Live preview, autosave, template switcher, content editor, schedule, publish controls |
| AI Atelier | Paste text or upload a photo; OpenAI vision extraction when configured, deterministic offline parser otherwise |
| Billing | Free / Utsav / Atelier plans, one-time Razorpay checkout, order history and demo activation |
| Accounts | Email + password (NextAuth credentials, scrypt hashes), account settings, password change |
| Sharing | WhatsApp `wa.me` links in demo mode, optional WhatsApp Cloud API in production, email adapter |
| Production plumbing | Validation, rate limits, CSP/security headers, health endpoint, sitemap, robots, PWA manifest, OG images, Docker |

### What is deliberately **not** claimed

The plans and marketing copy only advertise shipped software. There are no rooms/transport trackers, seating-plan builder, sub-event editor, CSV file upload or human event-manager promise. The guest list import is a paste-a-list flow; CSV export is real. This keeps the product honest and the roadmap clean.

---

## Stack

- **Next.js 14** App Router, React 18, TypeScript
- **Tailwind CSS** with a custom editorial design system (Fraunces, Manrope, IBM Plex Mono, Tiro Devanagari Hindi)
- **Prisma + SQLite** locally (portable schema; Postgres-ready with a provider change)
- **NextAuth v4** credentials provider + scrypt password hashing
- **Razorpay** REST checkout + HMAC verification + webhook
- **OpenAI** adapter with an offline parser fallback
- **WhatsApp Cloud API** adapter with `wa.me` fallback
- **Vitest** for focused unit tests
- **Playwright** scripts for visual QA

---

## Quick start

Requirements: Node.js 20+, npm.

```bash
npm install
cp .env.example .env
```

Fill at least these values in `.env`:

```env
DATABASE_URL="file:./dev.db"
APP_URL="http://localhost:3000"
NEXT_PUBLIC_BASE_URL="http://localhost:3000"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<random 32+ character secret>"
TOKEN_ENCRYPTION_KEY="<base64-encoded 32-byte key>"
```

Generate the two secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Use the output for `TOKEN_ENCRYPTION_KEY`; use a separate long random string for `NEXTAUTH_SECRET`.

Then create the database and seed the demo:

```bash
npm run setup
npm run dev
```

Open <http://localhost:3000>.

### Demo account

| Field | Value |
| --- | --- |
| Email | `demo@katha.events` |
| Password | `demo1234` |
| Wedding invite | `/i/aarav-weds-meher-demo` |
| Personal invite | `/i/aarav-weds-meher-demo?g=demo-guest-rohan-2026` |
| Guest pass | `/checkin/demo-guest-rohan-2026` |
| Corporate invite | `/i/the-long-table-demo` |
| Free-plan birthday | `/i/maya-turns-seven-demo` |

The demo is safe to reseed at any time with `npm run db:seed`.

---

## Plans

Prices are one-time per event. There are no subscriptions and no per-guest fees.

| Plan | Price | Guests | Watermark | Extras |
| --- | ---: | ---: | --- | --- |
| Katha Free | ₹0 | 25 | Yes, quiet | Every core tool |
| Utsav | ₹1,999 | 300 | No | Priority WhatsApp support |
| Atelier | ₹4,999 | 3,000 | No | Priority support, design review on request |

The full invitation, Guest Lens links, RSVP, wishes, gifting, QR passes and check-in desk are available on **every** plan. Paid plans add reach and remove the watermark. Custom domains are marked “coming soon” and are not part of the current build.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Marketing home |
| `/templates`, `/templates/[slug]` | Design collection |
| `/occasions`, `/occasions/[slug]` | Occasion landing pages |
| `/pricing`, `/about`, `/faq` | Product and commercial pages |
| `/i/[slug]` | Public living invitation (noindex) |
| `/i/[slug]?g=<token>` | Personalised Guest Lens invite |
| `/checkin/[token]` | Guest pass + QR |
| `/login`, `/signup` | Host authentication |
| `/dashboard` | Host overview |
| `/dashboard/events` | Event browser |
| `/dashboard/events/new` | Event creation wizard |
| `/dashboard/events/[id]` | Event overview and readiness list |
| `/dashboard/events/[id]/guests` | Guest CRM |
| `/dashboard/events/[id]/wishes` | Wish moderation |
| `/dashboard/events/[id]/checkin` | Door desk |
| `/dashboard/events/[id]/settings` | Event settings |
| `/dashboard/events/[id]/billing` | Event plan and orders |
| `/studio/[eventId]` | Invitation studio |
| `/dashboard/settings` | Account settings |
| `/dashboard/billing` | Account billing and order history |
| `/api/health` | Health and integration status |

---

## Architecture

```text
app/                 Next.js routes, API handlers and metadata files
components/          Marketing, dashboard, invite, studio and UI components
lib/                 Domain logic: plans, templates, invite view model, AI, payments,
                     WhatsApp, email, crypto, validation, formatting and slugs
prisma/              Portable schema + demo seed
scripts/             Docker entrypoint and Playwright QA scripts
docs/                Teardown and deployment notes
tests/               Vitest unit tests
legacy/              Archived early prototype; excluded from TypeScript
```

### Guest links and privacy

- Guest tokens are 144-bit random values.
- Only a SHA-256 hash is used for lookup; an AES-256-GCM encrypted copy lets the host resend the link.
- Public invitation pages are `noindex` and blocked from framing.
- The guest list is never rendered on the public invitation.
- Check-in is an event record, not an RSVP mutation; undo removes the check-in and leaves the original reply intact.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Generate Prisma client and build for production |
| `npm start` | Start the production build |
| `npm run typecheck` | TypeScript check without emitting |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Watch mode |
| `npm run db:push` | Sync the Prisma schema |
| `npm run db:seed` | Reseed the demo account and events |
| `npm run db:studio` | Open Prisma Studio |
| `npm run setup` | Generate client, push schema, seed demo |

Visual QA:

```bash
node scripts/qa-ui.mjs
```

Screenshots land in `qa/`. The script expects the dev server on `http://localhost:3000`.

---

## Integrations and demo mode

Katha is designed to boot with **no paid keys**. Every integration has a labelled fallback.

| Integration | With keys | Without keys |
| --- | --- | --- |
| Razorpay | Live/test checkout + signature verification + webhook | Demo orders marked `DEMO`; no money moves |
| WhatsApp Cloud API | Sends text messages | Opens a ready-to-send `wa.me` link |
| OpenAI | Vision/text extraction and drafted copy | Deterministic offline parser; image OCR disabled |
| Resend | Transactional email | Logged / no-op fallback |

`DEMO_MODE` defaults to `true`. Set `DEMO_MODE=false` only when you are ready to enable live Razorpay, WhatsApp, OpenAI and email together. Rate limiting is in-process; a multi-instance deployment should add a shared store before scaling out.

Production caveats are documented in [`docs/deployment.md`](docs/deployment.md).

---

## Deployment

### Docker (recommended for a single host)

```bash
docker compose up --build -d
```

The compose file uses a named volume at `/app/data` for SQLite and runs `prisma db push` on boot. Set `SEED_DEMO=true` to seed the demo account on first start, then set it to `false`.

### Vercel / serverless

SQLite on a serverless filesystem is ephemeral. For Vercel, use a hosted Postgres database:

1. Change `provider` in `prisma/schema.prisma` from `sqlite` to `postgresql`.
2. Set `DATABASE_URL` to the hosted Postgres connection string.
3. Run `npx prisma db push` (or migrations) against the hosted database.
4. Add all environment variables from `.env.example` to the Vercel project.
5. Set `APP_URL`, `NEXT_PUBLIC_BASE_URL` and `NEXTAUTH_URL` to the production origin.

Read the full checklist, including Razorpay webhooks, WhatsApp templates, backups and security, in [`docs/deployment.md`](docs/deployment.md).

---

## Renaming the brand

Katha is a working name. To rename it:

1. Change `SITE.name`, `SITE.description`, `SITE.email` and `SITE.socials` in `lib/utils.ts`.
2. Change the wordmark text in `components/brand/wordmark.tsx` (and `DevanagariMark` if used).
3. Update metadata in `app/layout.tsx`, `app/manifest.ts`, `app/icon.svg`, `app/opengraph-image.tsx`, `app/twitter-image.tsx` and `lib/og.tsx`.
4. Update plan names and watermark copy in `lib/plans.ts`, `components/invite/invite-experience.tsx` and the legal pages.
5. Update email sender defaults in `.env.example` and `lib/env.ts`.
6. Update the demo email domain in `prisma/seed.ts` if you want a branded demo.

There is no brand name hidden in a compiled asset; a search for `Katha` and `katha` finds every remaining string.

---

## Tests and quality gates

```bash
npm run typecheck
npm test
npm run build
```

The test suite covers plans and marketing truthfulness, validation schemas, date/timezone conversion, token hashing/encryption, slug and CSV helpers, and the offline AI parser. Visual and API smoke tests are documented in the deployment guide.

---

## Known limitations

- SQLite is the default for zero-config local development; multi-instance deployments need Postgres.
- No camera-based QR scanner at the door yet. Guests carry QR passes; the desk searches by name or pastes a pass link/code.
- Guest import is paste-a-list, not CSV file upload. CSV export is supported.
- Custom domains, seating plans, room/transport tracking and sub-event schedules are roadmap items, not current features.
- Full Hindi UI translation is not complete; Hindi/Devanagari content in invitations works.
- Demo mode never moves money and never sends a real WhatsApp message.

---

## License and attribution

This codebase was written for this project. The visual language, copy and components are original. Third-party libraries retain their own licenses. The Joy Invite teardown is research commentary, not copied code or assets.
