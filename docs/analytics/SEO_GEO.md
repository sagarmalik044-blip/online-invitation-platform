# SEO and GEO Architecture and Control Centre

Owner: Agent 09.

- Status: **Proposed**, revised in T-029 (2026-11-10)
- Date: 2026-11-08
- Baseline: Bible §16; FR-SEO-01..08; ADR-012 §6 and Amendment 2; ADR-002 Amendment 4; ADR-018; owner decisions OD-10, OD-11, L-21 (A-07).

## 1. Non-negotiable rules

1. **Never fabricate.** No invented rankings, impressions, AI citations, review counts, ratings, "trending" claims or structured-data values.
2. **Imported means labelled.** Every number in the control centre comes from a named source (Google Search Console, Bing Webmaster Tools, CrUX/RUM, our crawler, our analytics) and shows that source and its "as of" date. A missing source shows "no data", never an estimate.
3. **Nothing on the invite host is indexed.** Every URL on `invite.invitationhub.store` (guest invitations at `/{event-slug}/{token}`, the `/i/{token}` alias, link-state pages and the post-event promo pages served on the same URLs) carries `X-Robots-Tag: noindex, nofollow` and a matching meta tag, and is excluded from every sitemap. Search crawlers may fetch these URLs so that the noindex and the preview tags can be read; AI crawlers are blocked there (§6). The portals (`admin.invitationhub.site`, `partners.invitationhub.site`), `api.` and `media.` are never indexed either.
4. **Structured data matches visible content.** Prices in `Offer` come from the live server price, `AggregateRating` appears only with genuine on-site reviews, and FAQ markup appears only where the FAQ is visible on the page.

## 2. Metadata model (admin-managed, versioned)

| Table | Key fields |
|---|---|
| `seo_pages` | `id`, `route_pattern` / `entity_ref` (template, category, occasion, landing), `locale` (any enabled language), `status` (draft, published), `translation_reviewed` |
| `seo_page_versions` | `title` (≤ 60 characters target), `description` (≤ 160), `canonical_url`, `robots` (index/noindex, follow/nofollow), `og{title, description, image_asset_id}`, `twitter{card}`, `structured_data_overrides jsonb` (validated), `h1`, `intro_copy`, `faq[]`, `internal_links[]`, `author`, `reason`, `created_by`, `published_at` |
| `redirects` | `from_path` (unique), `to_path`, `code` (301 or 308), `created_by`, `reason`, `hit_count`, `last_hit_at` |
| `seo_crawl_results` | URL, status, canonical, title/description lengths, h1 count, broken links, image alt missing, last crawled |
| `search_console_daily` | Date, page, query (as provided by the API), clicks, impressions, CTR, position, source |
| `cwv_daily` | Route class, metric, p75, sample count, source (RUM or CrUX) |

- Defaults are generated from the entity (template name, category, price). An admin override wins.
- Publishing a version revalidates the affected ISR tags (FRONTEND_ARCHITECTURE §3). Every change is audit-logged.

## 3. Control centre features (`admin./seo`)

| Feature | Description | FR |
|---|---|---|
| Pages | List, search and edit metadata by entity. Preview the SERP snippet and social card. Diff between versions. | FR-SEO-01 |
| Canonicals and robots | Per page; bulk rules per page type; warnings for conflicts (noindex + canonical elsewhere) | FR-SEO-02 |
| Sitemaps | Sitemap index generated from the database (templates, categories, occasions, landing pages, content), split at 10k URLs. `lastmod` is the real content change time, not request time. Ping-free; submitted via Search Console. | FR-SEO-02 |
| Robots | `robots.txt` is generated per host and environment (§6.1). On `invitationhub.store` it disallows `/dashboard/`, `/studio/`, `/checkout/`, `/start`, `/login`, `/signup`, `/r/`. On `invite.` it allows search and preview crawlers (noindex is set per page) and disallows AI crawlers. Portals, `api.` and `media.` are `Disallow: /`. Staging and dev are `Disallow: /` plus basic auth. | FR-SEO-02 |
| Structured data | Per page-type templates (§4), with a live validator (schema.org shapes plus Google rich-result requirements checked in CI) | FR-SEO-03 |
| Redirects | CRUD with loop and chain detection, bulk import CSV (formula-safe), and automatic redirects on slug change | FR-SEO-04 |
| Broken-link monitor | A weekly internal crawl (our worker, respects robots) records 4xx/5xx internal links, redirect chains longer than 1 hop, and missing alt text | FR-SEO-04 |
| Internal linking | A graph of internal links per page. Orphan pages, and pages with fewer than 3 inbound links, are flagged. Related-template suggestions (rule-based). | FR-SEO-04 |
| Indexation | Search Console URL Inspection API (quota-aware, sampled) plus coverage reports. Shown only as imported. | FR-SEO-05 |
| Search performance | Search Console Search Analytics (daily import, 16-month history) and Bing Webmaster API, by page and query | FR-SEO-05 |
| Core Web Vitals | RUM p75 per route class and device (from `web_vital_measured`), plus CrUX API origin and URL data where available | FR-SEO-06 |
| Landing pages | Create category, occasion, tradition and city pages from a template with **required unique content fields** (intro ≥ 150 words, unique FAQ, curated templates). Publishing is blocked if content duplicates another page more than 70% (shingle similarity). | FR-SEO-07 |
| GEO | AI crawler on/off toggle for marketing pages, `llms.txt` management and AI-referral reporting (§6) | FR-SEO-08 |

## 4. Structured data by page type

| Page | JSON-LD |
|---|---|
| All marketing pages | `Organization` (once, site-wide), `WebSite` with `SearchAction` (sitelinks search box) |
| Home | `Organization`, `WebSite`; `FAQPage` only if the FAQ section is visible |
| Template detail | `Product` (name, image, description, brand, category, `sku` = template ID + version), `Offer` (price from the live server quote, `priceCurrency` INR, `availability` InStock, `priceValidUntil` only when a real promo end exists), `BreadcrumbList`. **No `AggregateRating`** until genuine reviews exist. |
| Template list / category / collection | `CollectionPage` + `ItemList` (positions match the visible order) + `BreadcrumbList` |
| Occasion / city landing | `CollectionPage`, `BreadcrumbList`, `FAQPage` (unique per page) |
| How it works / guides | `HowTo` where the steps are visible; `Article` for guides |
| FAQ | `FAQPage`, with questions **not duplicated** across pages. Each question has one canonical home. |
| Guest invitation | **None.** Only `noindex` plus OG/Twitter preview tags (per-guest first name and event title; no phone, email or full address; ADR-002 §8). The admin-managed `preview_card_brand` line may appear in the OG description (ADR-018). |
| Post-event promo page (invite host) | **None.** `noindex`. OG tags for sharing come from the promo page version. |

## 5. Internationalisation and hreflang

- **Seven launch languages** (OD-10):

  | Language | hreflang | Path prefix |
  |---|---|---|
  | English | `en-IN` | none (default) |
  | Hindi | `hi-IN` | `/hi/` |
  | Marathi | `mr-IN` | `/mr/` |
  | Gujarati | `gu-IN` | `/gu/` |
  | Bengali | `bn-IN` | `/bn/` |
  | Tamil | `ta-IN` | `/ta/` |
  | Telugu | `te-IN` | `/te/` |

- Languages are data. A language the admin adds gets its prefix and hreflang code from the `languages` table, with no deploy.
- Each indexable localised page emits a **self-referencing** `<link rel="alternate" hreflang>` plus one for every other language in which that page exists and is indexable, and `hreflang="x-default"` pointing to `en-IN`. The sitemap carries the same `xhtml:link` alternates.
- **Alternates only between indexable pages.** A page that is `noindex` in a language (for example an unreviewed translation) is left out of the hreflang set of the other languages.
- Translated pages need genuinely translated, reviewed content. Machine-translated pages stay `noindex` until a human has reviewed them (`translation_reviewed`).
- A canonical URL points to its own locale version, never across locales.
- The sticky language switcher (`FRONTEND_ARCHITECTURE.md` §4.6) renders real `<a href>` links to the other locale URLs, so crawlers can follow them. It never redirects by browser language; it may suggest a language.
- Guest and promo pages on the invite host have no hreflang: they are `noindex`.

## 6. GEO (generative engine optimisation)

**Goal:** be accurately represented, and recommended, in AI assistants' answers about digital invitations in India. Only measurable signals are reported.

**Owner decision (L-21, A-07): AI crawlers may read the marketing pages, with full GEO. The admin can switch this off. Guest, promo, app and portal pages are always blocked or `noindex`.**

### 6.1 Crawl access policy per host

| Host / paths | Search crawlers | Link-preview crawlers (WhatsApp, facebookexternalhit, Telegram, Twitterbot…) | AI crawlers (training and AI search) |
|---|---|---|---|
| `invitationhub.store` marketing and marketplace pages, all 7 locales | Allowed, indexed | Allowed | **Allowed when the admin GEO toggle is on (default on)**; `Disallow: /` for AI user agents when off |
| `invitationhub.store` app paths (`/dashboard/`, `/studio/`, `/checkout/`, `/start`, auth pages, `/r/`) | Disallowed | n/a | Disallowed |
| `invite.invitationhub.store` (guest invitations, `/i/` alias, promo pages) | Allowed to fetch so `noindex` is seen; never indexed | Allowed (per-guest OG cards) | **Always disallowed** |
| `admin.invitationhub.site`, `partners.invitationhub.site`, `api.`, `media.` | Disallowed + `noindex` + auth | n/a | Disallowed |

- **AI crawler list** (versioned config, reviewed quarterly): for example GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Google-Extended (a robots token), Applebot-Extended, Meta-ExternalAgent, CCBot. Regular search crawlers (Googlebot, Bingbot) follow the search column.
- **The toggle** lives in `admin./seo/geo`, is audited, and regenerates `robots.txt` (cached ≤ 1 h and purged on change).
- **Cloudflare must agree with the toggle.** Cloudflare can block AI crawlers at the edge and can manage `robots.txt` itself; new zones may block AI crawlers by default. The edge settings are part of the IaC and are synced with the toggle: allowed on the marketing host when the toggle is on, blocked on the invite host and portals always. A CI check fetches `robots.txt` per host and compares it with the toggle.
- Blocking at robots level is advisory. On the invite host the real protection is the capability token and `noindex`; nothing personal is reachable without a token.

### 6.2 Full GEO on marketing pages

| Practice | Implementation |
|---|---|
| Clear entity facts | An "About" page and an Organization schema with consistent name (InvitationHub), description, founding info and contact, the grievance officer and the domains; consistent profiles across the web (owner-managed) |
| Answer-first content in 7 languages | Guides and FAQ written as direct answers (what, how much, how it works, how shagun works, which languages), each with a stable URL, a visible "last updated" date and reviewed translations |
| Facts AI answers need | A public pricing page with live prices; feature pages (personal links, RSVP, shagun direct to UPI with no fee, multi-ceremony, 7 languages, photo gallery); comparison and "how to" guides. Every claim is true at the time of crawl. |
| Machine-readable summaries | `/llms.txt` (a curated index of key pages with one-line descriptions) and an optional `/llms-full.txt` with a plain-text product overview. Both are generated from CMS content, **contain only public facts**, and exist only when the GEO toggle is on. |
| Server-rendered content | Everything that matters is in the server HTML (ISR), fast and without client-only rendering (§7) |
| Freshness | Accurate `lastmod`; the pricing page reflects live prices |

**Measurement (only these):**

1. **Referral traffic from AI assistants:** sessions whose `referrer_domain` is a known assistant domain (chat.openai.com/chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com, claude.ai, …), or whose `utm_source` is set by those tools. Reported as "AI-assistant referrals". The list of domains is versioned config.
2. **Crawler activity:** server-log counts of known AI crawler user agents per page (from CDN logs), with verified IP ranges where the vendor publishes them.
3. **Manual citation checks:** a quarterly scripted prompt set, in English and the other launch languages, run by a person, with results recorded as "manual check on <date>: cited / not cited, with screenshot". Always labelled manual, never extrapolated into a "visibility score".

There is no metric called "AI visibility %" unless a vendor API provides real data. If one is adopted later, the vendor is named on the tile.

## 7. Performance hooks

- SEO pages are ISR and reach LCP ≤ 2.5 s at p75 on mobile (NFR-PF-02/03). CWV regressions above the threshold page Agents 09 and 12.
- Images have alt text (required at upload), explicit dimensions and AVIF/WebP.
- Each locale's `<title>` and meta description are server-rendered. Content that matters for SEO is never rendered only on the client.

## 8. Ownership and workflow

- Marketing (role `seo.edit`) edits page metadata and landing content. Publishing needs `seo.publish`. Structured-data overrides need `seo.admin` and pass CI validation.
- Any bulk change (more than 50 pages) runs as a preview job first, showing the affected URLs and a diff, then needs approval.
