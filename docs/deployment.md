# Deployment guide

Katha is a Next.js 14 application with Prisma. It runs locally on SQLite with zero configuration. For production, choose one of two paths:

1. **Single host / Docker** — SQLite on a persistent volume. Simplest and cheapest for an early product.
2. **Serverless / managed Postgres** — switch the Prisma provider to Postgres and deploy to Vercel, Render, Railway, Fly.io or a VPS.

Do not run SQLite on a serverless filesystem. The database file is ephemeral there.

---

## 1. Environment variables

Copy `.env.example` and fill what you have. The app boots without paid keys and labels every fallback.

### Required in every environment

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | `file:./dev.db` locally; `file:/app/data/katha.db` in Docker; a Postgres URL in production |
| `APP_URL` | Public origin, no trailing slash, e.g. `https://katha.events` |
| `NEXT_PUBLIC_BASE_URL` | Same public origin. Used in links and metadata; inlined at build time |
| `NEXTAUTH_URL` | Same public origin |
| `NEXTAUTH_SECRET` | Long random string. Rotating it invalidates sessions |
| `TOKEN_ENCRYPTION_KEY` | Base64 of exactly 32 random bytes. Rotating it makes existing guest links undecryptable |

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### Optional integrations

| Variable | Effect when set | Effect when absent |
| --- | --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Real/test Razorpay checkout | Demo orders; no money moves |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies webhook signatures | Webhook route rejects unsigned events |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | Sends via WhatsApp Cloud API | Prepares `wa.me` links |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Vision/text extraction | Offline parser; image OCR disabled |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends email | Logs / no-op |
| `PLATFORM_GIFT_CUT_PCT` | Gift platform fee percentage | Defaults to 5 |
| `DEMO_MODE` | `false` enables live Razorpay, WhatsApp, OpenAI and email | `true` forces demo fallbacks for every integration |

Rate limiting is in-process. Run a single app instance, or add a shared rate-limit store (for example Redis) before scaling to multiple instances.

---

## 2. Docker deployment

### Build and start

```bash
docker compose up --build -d
```

The compose file:

- builds the app with `NEXT_PUBLIC_BASE_URL` as a build argument,
- mounts a named volume at `/app/data` for SQLite and forces `DATABASE_URL=file:/app/data/katha.db`,
- runs `prisma db push` on boot,
- optionally seeds the demo when `SEED_DEMO=true`,
- exposes port `3000`,
- includes a health check against `/api/health`.

The image runs as the unprivileged `node` user. `prisma db push` refuses destructive changes by default; set `PRISMA_ACCEPT_DATA_LOSS=true` only for a deliberate, backed-up schema reset. Back up the volume before changing the schema.

### First boot

```bash
SEED_DEMO=true docker compose up --build -d
```

Once the demo data exists, set `SEED_DEMO=false` in `.env` or the compose environment and restart. Seeding deletes and recreates the demo account, so never leave it enabled on a production database.

### Reverse proxy

Put Caddy, Nginx or a managed load balancer in front of the app and terminate TLS there. Forward:

- `Host`
- `X-Forwarded-For`
- `X-Forwarded-Proto`

Set `APP_URL`, `NEXT_PUBLIC_BASE_URL` and `NEXTAUTH_URL` to the public HTTPS origin. Rebuild after changing `NEXT_PUBLIC_BASE_URL` because it is inlined into the client bundle.

### Backups

Back up the SQLite file from the volume:

```bash
docker run --rm -v katha_katha-data:/data -v "$PWD/backups:/backup" alpine \
  sh -c 'cp /data/katha.db /backup/katha-$(date +%Y%m%d-%H%M).db'
```

For a busy event, back up before the event and after check-in closes. Test a restore on a staging copy.

---

## 3. Managed Postgres deployment

1. Change the datasource provider:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

The schema intentionally uses portable types (no enums or native JSON), so no other model changes are needed.

2. Set `DATABASE_URL` to the managed Postgres URL.
3. Run:

```bash
npx prisma generate
npx prisma db push
```

For a long-lived production database, prefer `prisma migrate deploy` with checked-in migrations. `db push` is convenient for a first deploy but does not preserve migration history.

4. Seed only if you want the demo account:

```bash
npm run db:seed
```

5. Build and start:

```bash
npm ci
npm run build
npm start
```

### Vercel notes

- Add every environment variable to the project.
- Set the build command to `npm run build`.
- Set the output to the default Next.js output.
- Use a hosted Postgres provider; do not point `DATABASE_URL` at a local file.
- Add the production origin to `NEXTAUTH_URL` and `NEXT_PUBLIC_BASE_URL`.
- Redeploy after changing `NEXT_PUBLIC_BASE_URL`.

---

## 4. Razorpay

1. Create a Razorpay account and generate test keys.
2. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
3. Set `DEMO_MODE=false` when you are ready to take real money.
4. Add a webhook endpoint:

```text
https://<your-domain>/api/webhooks/razorpay
```

5. Subscribe to `payment.captured` and `order.paid`. These are the events the handler activates plans and gifts for. `payment.authorized` is deliberately ignored: an authorization is not settled money and may still fail to capture.
6. Verify the webhook signature in the Razorpay dashboard and keep the secret in your environment, never in the repo.
7. Test the full flow with Razorpay test cards before switching to live keys.
8. Confirm the gift settlement process and platform fee with your accountant. The app records gift orders, but actual settlement to the host is an operational process.

Demo mode is intentionally obvious: orders are stored with provider `DEMO` and the UI says no money moved.

---

## 5. WhatsApp Cloud API

1. Create a Meta Business app and a WhatsApp Business phone number.
2. Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID`.
3. For production sends outside the 24-hour service window, use an approved template. The current adapter sends text messages; set `WHATSAPP_TEMPLATE_NAME` only if you extend the adapter for templates.
4. Verify the business display name, privacy policy and opt-in language.
5. Keep a `wa.me` fallback: if the API fails, the host can still open a ready-to-send chat link.

Do not send promotional messages to guests who did not opt in. The host is responsible for the guest contact data they upload.

---

## 6. OpenAI / AI Atelier

1. Set `OPENAI_API_KEY` and `OPENAI_MODEL`.
2. Image OCR requires a vision-capable model.
3. The adapter extracts fields; it does not publish automatically. Every field stays editable in the studio.
4. Without a key, the deterministic offline parser handles typical English invitations and the UI clearly labels demo mode.
5. Cap usage at the application level (`/api/ai/scan` is rate-limited per user) and set a spend limit in the OpenAI dashboard.

---

## 7. Security checklist

- [ ] Strong, unique `NEXTAUTH_SECRET` and `TOKEN_ENCRYPTION_KEY`; stored in a secret manager, not Git.
- [ ] HTTPS everywhere; HSTS at the proxy.
- [ ] `APP_URL`, `NEXTAUTH_URL` and `NEXT_PUBLIC_BASE_URL` all use the canonical origin.
- [ ] Razorpay webhook secret configured; unsigned events rejected.
- [ ] Database backups scheduled and restore-tested.
- [ ] Rate limits are in-process; deploy a single instance or add a shared store before scaling out.
- [ ] Guest data export/deletion process documented and tested.
- [ ] Legal pages reviewed by a lawyer for your entity and jurisdiction.
- [ ] Error monitoring (Sentry or equivalent) and uptime checks on `/api/health`.
- [ ] Logs do not contain guest tokens, passwords, full phone numbers or payment secrets.
- [ ] Public invites remain `noindex`; dashboard and studio are not crawlable.
- [ ] CSP reviewed after adding any new third-party script.

The app ships with CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict referrer policy, a permissions policy and no-store API caching. Development adds `'unsafe-eval'` for Next's dev bundle; production does not.

---

## 8. Smoke test after deploy

Run these in order:

1. `GET /api/health` returns `200` with `database: "ok"` and the expected integration modes.
2. Sign up with a new email, create an event and publish it.
3. Open the public invite on a phone and on desktop.
4. Open a personal guest link; submit an RSVP; confirm it appears in the dashboard.
5. Submit a wish; confirm it is unapproved until moderated.
6. Create a test gift; confirm demo/live behaviour is labelled correctly.
7. Open the check-in desk; check a guest in; undo; confirm the original RSVP status is unchanged.
8. Print the roster and confirm the print stylesheet hides the app chrome.
9. Share a WhatsApp message; confirm the link opens the correct invite.
10. Check `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/opengraph-image` and an invite OG image.
11. Run `node scripts/qa-ui.mjs` against the deployed origin (update the base URL first).

---

## 9. Operations

- **Before the event:** back up the database, export the guest list, print the roster, test the door device's network and confirm the check-in staff account.
- **During the event:** keep the check-in desk open on a charged phone/laptop; use search or pass codes; undo mistaken check-ins immediately.
- **After the event:** moderate and archive wishes, export the final guest list, reconcile gifts, then archive the event.
- **Incident response:** rotate `NEXTAUTH_SECRET` to invalidate sessions; rotate `TOKEN_ENCRYPTION_KEY` only with a planned re-encryption of guest tokens; rotate Razorpay/WhatsApp/OpenAI keys in their dashboards.

---

## 10. Known production limitations

- SQLite is single-writer. For high concurrency, use Postgres.
- No camera QR scanner at the door; the desk searches by name or accepts a pasted pass link/code.
- No CSV file upload; guest import is paste-a-list.
- Custom domains, seating, rooms/transport and sub-events are roadmap items.
- Email is a thin adapter; transactional templates should be reviewed before relying on it.
- The WhatsApp adapter sends text messages; template messages need an extension for out-of-window sends.
- The design review and priority support are operational promises, not automated software features.
