# SEO and GEO Architecture and Control Centre

Owner: Agent 09.

- Status: **Proposed**
- Date: 2026-11-08
- Baseline: Bible §16; FR-SEO-01..08; ADR-012 §6; audit T-005 §7 (F-2, F-9).

## 1. Non-negotiable rules

1. **Never fabricate.** No invented rankings, impressions, AI citations, review counts, ratings, "trending" claims or structured-data values.
2. **Imported means labelled.** Every number in the control centre comes from a named source (Google Search Console, Bing Webmaster Tools, CrUX/RUM, our crawler, our analytics) and shows that source and its "as of" date. A missing source shows "no data", never an estimate.
3. **Guest invitations are never indexed.** They are excluded from sitemaps, carry `noindex` (header and meta), and stay crawlable so that noindex and preview tags can be read.
4. **Structured data matches visible content.** Prices in `Offer` come from the live server price, `AggregateRating` appears only with genuine on-site reviews, and FAQ markup appears only where the FAQ is visible on the page.

## 2. Metadata model (admin-managed, versioned)

| Table | Key fields |
|---|---|
| `seo_pages` | `id`, `route_pattern` / `entity_ref` (template, category, occasion, landing), `locale`, `status` (draft, published) |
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
| Sitemaps | Sitemap index generated from the database (templates, categories, occasions, landing pages, content), split at 10k URLs. `lastmod` is the real content change time, not request time (fixes F-9). Ping-free; submitted via Search Console. | FR-SEO-02 |
| Robots | `robots.txt` is managed per environment. **Production allows `/i/`** (noindex set at the page level, fixes F-2). It disallows `/api/`, `/dashboard/`, `/studio/`, `/checkout/`. Staging and dev are `Disallow: /` plus basic auth. | FR-SEO-02 |
| Structured data | Per page-type templates (§4), with a live validator (schema.org shapes plus Google rich-result requirements checked in CI) | FR-SEO-03 |
| Redirects | CRUD with loop and chain detection, bulk import CSV (formula-safe), and automatic redirects on slug change | FR-SEO-04 |
| Broken-link monitor | A weekly internal crawl (our worker, respects robots) records 4xx/5xx internal links, redirect chains longer than 1 hop, and missing alt text | FR-SEO-04 |
| Internal linking | A graph of internal links per page. Orphan pages, and pages with fewer than 3 inbound links, are flagged. Related-template suggestions (rule-based). | FR-SEO-04 |
| Indexation | Search Console URL Inspection API (quota-aware, sampled) plus coverage reports. Shown only as imported. | FR-SEO-05 |
| Search performance | Search Console Search Analytics (daily import, 16-month history) and Bing Webmaster API, by page and query | FR-SEO-05 |
| Core Web Vitals | RUM p75 per route class and device (from `web_vital_measured`), plus CrUX API origin and URL data where available | FR-SEO-06 |
| Landing pages | Create category, occasion, tradition and city pages from a template with **required unique content fields** (intro ≥ 150 words, unique FAQ, curated templates). Publishing is blocked if content duplicates another page more than 70% (shingle similarity). | FR-SEO-07 |
| GEO | See §6 | FR-SEO-08 |

## 4. Structured data by page type

| Page | JSON-LD |
|---|---|
| All marketing pages | `Organization` (once, site-wide), `WebSite` with `SearchAction` (sitelinks search box) |
| Home | `Organization`, `WebSite`; `FAQPage` only if the FAQ section is visible |
| Template detail | `Product` (name, image, description, brand, category, `sku` = template ID + version), `Offer` (price from the live server quote, `priceCurrency` INR, `availability` InStock, `priceValidUntil` only when a real promo end exists), `BreadcrumbList`. **No `AggregateRating`** until genuine reviews exist. |
| Template list / category / collection | `CollectionPage` + `ItemList` (positions match the visible order) + `BreadcrumbList` |
| Occasion / city landing | `CollectionPage`, `BreadcrumbList`, `FAQPage` (unique per page) |
| How it works / guides | `HowTo` where the steps are visible; `Article` for guides |
| FAQ | `FAQPage`, with questions **not duplicated** across pages. Each question has one canonical home (fixes the duplication in T-005). |
| Guest invitation | **None.** Only `noindex` plus OG/Twitter preview tags (per-guest first name and event title; no phone, email or full address; ADR-002 §8). |

## 5. Internationalisation and hreflang

- Locales are `en-IN` (default, unprefixed) and `hi-IN` (`/hi/...`). Future languages are added per locale.
- Each localised page emits `<link rel="alternate" hreflang="en-IN">`, `hreflang="hi-IN"` and `hreflang="x-default"` (pointing to `en-IN`). The sitemap carries `xhtml:link` alternates too.
- Hindi pages need genuinely translated, reviewed content. Machine-translated pages stay `noindex` until a human has reviewed them.
- A canonical URL points to its own locale version, never across locales.

## 6. GEO (generative engine optimisation)

**Goal:** be accurately represented in AI assistants' answers about digital invitations in India. Only measurable signals are reported.

| Practice | Implementation |
|---|---|
| Clear entity facts | An "About" page and an Organization schema with consistent name, description, founding info and contact; consistent profiles across the web (owner-managed) |
| Answer-first content | Guides and FAQ written as direct answers (what, how much, how it works), each with a stable URL and a visible "last updated" date |
| Machine-readable summaries | `/llms.txt` (a curated index of key pages with one-line descriptions) and an optional `/llms-full.txt` with a plain-text product overview. Both are generated from CMS content and **contain only public facts**. |
| Crawl access policy | Robots rules for AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended, …) are an **owner decision**, defaulting to allowing public marketing pages. They are never allowed on `/i/` (noindex guest pages; AI crawlers are additionally disallowed on `/i/` because there is no preview purpose for them). |
| Freshness | Accurate `lastmod`; the pricing page reflects live prices |

**Measurement (only these):**

1. **Referral traffic from AI assistants:** sessions whose `referrer_domain` is a known assistant domain (chat.openai.com/chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com, claude.ai, …), or whose `utm_source` is set by those tools. Reported as "AI-assistant referrals". The list of domains is versioned config.
2. **Crawler activity:** server-log counts of known AI crawler user agents per page (from CDN logs), with verified IP ranges where the vendor publishes them.
3. **Manual citation checks:** a quarterly scripted prompt set run by a person, with results recorded as "manual check on <date>: cited / not cited, with screenshot". Always labelled manual, never extrapolated into a "visibility score".

There is no metric called "AI visibility %" unless a vendor API provides real data. If one is adopted later, the vendor is named on the tile.

## 7. Performance hooks

- SEO pages are ISR and reach LCP ≤ 2.5 s at p75 on mobile (NFR-PF-02/03). CWV regressions above the threshold page Agents 09 and 12.
- Images have alt text (required at upload), explicit dimensions and AVIF/WebP.
- Each locale's `<title>` and meta description are server-rendered. Content that matters for SEO is never rendered only on the client.

## 8. Ownership and workflow

- Marketing (role `seo.edit`) edits page metadata and landing content. Publishing needs `seo.publish`. Structured-data overrides need `seo.admin` and pass CI validation.
- Any bulk change (more than 50 pages) runs as a preview job first, showing the affected URLs and a diff, then needs approval.
