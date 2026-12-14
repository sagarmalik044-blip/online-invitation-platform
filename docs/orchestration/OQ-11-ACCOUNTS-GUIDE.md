# OQ-11 — the four Phase 5 accounts: how to open each one (guide for the owner)

Written 2026-12-14 by ih-chief. Open them in this order (anything missing from one box is fine to fill later — tell me once
each one is done). **Never paste a password, API key or recovery code in chat** — after the accounts exist I will tell you
which value goes into which local, git-ignored file.

## 1. Private GitHub repository (code + CI) — 5 minutes, ₹0
1. Sign in at github.com (an account is enough; free plan is fine — private repos get 2,000 Actions minutes/month).
2. **New repository** → name it e.g. `invitationhub` → visibility **Private** → do **not** add a README/.gitignore/licence
   (the repo already has files).
3. Copy the repository URL (`https://github.com/<you>/invitationhub`) and tell me.
4. After the repo exists: Settings → Secrets and variables → Actions → add secrets there **when the CI needs them**
   (I will say which ones; never in chat).
5. What it unlocks: the 13-stage CI runs on GitHub (today the workflow exists but has never run on a runner), and the
   contract gate / required checks get real.

## 2. Cloudflare (DNS, CDN, edge) — 10 minutes, ₹0 on the Free plan
1. Sign up at cloudflare.com (Free plan).
2. **Add a domain** → `invitationhub.store` (then again for `invitationhub.site`).
3. Cloudflare shows two nameservers (something like `ada.ns.cloudflare.com` and `bob.ns.cloudflare.com`).
4. Log in at the registrar where you bought the two domains → find **DNS / Nameservers** → **change nameservers** to the
   two Cloudflare gave you → save.
5. Wait for activation (minutes to a few hours; Cloudflare emails you). Then tell me "Cloudflare nameservers done".
6. What it unlocks: DNS for `invitationhub.store`, `invite.`, `api.`, `media.`, `admin.` / `partners. invitationhub.site`
   (the map is already in `docs/api/API_CONVENTIONS.md`), TLS certificates, and later the edge caching of guest pages
   (P5-02's real numbers).

## 3. Oracle Cloud (Always Free — the server) — ~20 minutes, ₹0 on Always Free
1. Sign up at cloud.oracle.com with an email you check. It **asks for a card for identity verification only** — the
   Always Free tier does not charge; set a budget alert at the lowest amount (RELEASE_PROCESS G-1 asks for ₹1) as soon as
   the tenancy exists.
2. **Home region: Mumbai or Hyderabad** (India — data residency matters, OD-20).
3. Inside: Compute → Instances → **Create instance**: the Always Free shapes are **Ampere A1 (up to 4 OCPU / 24 GB RAM,
   ARM)** or the two AMD micro VMs. Pick one the IaC under `infra/modules/vm_host` expects — I will confirm the exact shape
   before you create it if you want me to check first.
4. Save the **tenancy OCID / region** where I can read it (not the password); SSH keys are generated later.
5. Tell me when the tenancy is ready — I open P5-15 / P5-16 / P5-14b (and the staging half of P5-17) against it.

## 4. Cashfree + Razorpay — sandbox/test only — 10 minutes, ₹0
The product's gateway combo is **Cashfree primary, Razorpay secondary (warm), PayU optional** (OD-23). For Phase 5 we only
need **test/sandbox keys** — no business verification, no real money.
1. **Cashfree**: merchant.cashfree.com → sign up → Test/Sandbox mode → copy the test App ID / Secret (tell me "sandbox
   ready", keep the values for the local file I name).
2. **Razorpay**: dashboard.razorpay.com → sign up → turn on **Test mode** → Settings → API Keys → Generate test keys.
3. What it unlocks: the payment module card (Phase 6/7) can test orders, webhooks and refunds for real without money.

## What I need back from you (one line each is enough)
- GitHub repo URL — done / not yet
- Cloudflare nameservers done — yes/no; and **which registrar** the domains are with (the one thing still open from OD-30)
- Oracle: tenancy ready — yes/no (region)
- Cashfree sandbox ready — yes/no · Razorpay test keys ready — yes/no

## The order that unblocks the most
1. **GitHub repo** (CI can finally run) → 2. **Cloudflare DNS** (domains go live, edge opens) → 3. **Oracle** (staging,
   observability P5-15, backup P5-16, IaC cloud half P5-14b) → 4. **payment sandbox** (later, when the payments card opens).
