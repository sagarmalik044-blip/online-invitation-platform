# Vivaah 3D — Production-Grade 3D Invitation Platform

## Phase 1 — Architecture
- **Frontend:** Next.js 14 App Router + TS + R3F/drei + GSAP ScrollTrigger + Lenis + Framer Motion + Tailwind
- **Backend:** Next.js Route Handlers (modular services in `src/`), Prisma + Postgres, Redis rate-limit/cache
- **Plugins:** `src/plugins/types.ts` contract + `flags.ts` env feature flags. Every major feature (stripe, razorpay, gifting, influencer, ads, offers, ai-suite, religion packs) is a toggleable plugin.
- **Ledgers:** `TemplateSaleLedger` (influencer-eligible) vs `GiftLedger` (platform-only, no influencer field) vs ads — enforced at Prisma schema + `src/payments/commission.ts`.
- **Security:** SHA-256 hashed invite tokens (256-bit), zod validation, rate limits, security headers in `next.config.mjs`, tokenized payments (no card data touches server).
- **AI:** `src/ai/engine.ts` adapter pattern (Heuristic local default; swap in Claude/OpenAI with keys), copy-gen, style suggest, fraud score, moderation.
- **3D:** `src/3d/ScrollEngine.tsx` (Lenis+ScrollTrigger→progress) + `HinduWeddingExperience.tsx` (adaptive high/low tier, lazy sections).

## Run
1. `cp .env.example .env` (add Postgres/Redis/Stripe/Razorpay/Resend keys)
2. `npm install && npx prisma migrate dev && npm run dev`
3. Free-tier alternatives: Neon/Supabase (Postgres), Upstash (Redis), Cloudflare R2 (S3), Resend free (email), Razorpay test + Stripe test, Ollama/local LLM via adapter.

## Verify
- `npm run typecheck` · `npm test` (ledger separation, tokens, AI) · `npm run build`

## Production readiness
- [x] Separate ledgers, unguessable links, validation, rate limits, OG tags, PWA manifest, i18n en/hi, multi-currency, Docker
- TODO before real money: OAuth + 2FA hardening, WAF/CDN, Sentry DSN, lawyer review of Terms/Privacy/Refund (`app/legal/*`), load-test low-end devices, WhatsApp Business approval.
