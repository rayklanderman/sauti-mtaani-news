# SEO Verification Report — Sauti Mtaani News

## 1. Worktree and branch

- Worktree path: `D:/STUDENT/sauti-mtaani-news-seo`
- Branch: `seo/news-technical-seo-local`
- Base SHA: `f962392` (release/news-source-first)
- Final SHA: `ee7bf6c` plus the SEO commits below
- Working-tree state: clean at commit; all changes committed locally
- Production, `main`, the main checkout, and the separate civic platform were NOT touched. No push, merge, PR, Vercel deploy, or remote Supabase access.

## 2. Before / after for audited URLs

| Surface | Status | Title | Canonical | Robots | Social image | Schema | XML inclusion |
|---|---|---|---|---|---|---|---|
| `/` (before) | 200 | default | `/` (root default on all) | index/follow | /brand/og-default.jpg | none | sitemap only |
| `/` (after) | 200 | Sauti Mtaani News — … | `/` | index/follow, max-image-preview:large | /brand/og-default.jpg | WebSite + NewsMediaOrganization | sitemap |
| `/latest` (before) | 200 | Latest news | /latest | inherited | inherited | none | sitemap |
| `/latest` (after) | 200 | Latest news + H1 | /latest | index/follow | branded fallback | — | sitemap |
| `/latest?page=2` (after) | 200 | Latest news — page 2 | /latest?page=2 | index/follow | — | — | sitemap |
| `/section/development` | 200 | section name (+ page N) | /section/development (+ ?page=N) | index/follow (empty archives noindex) | branded fallback | BreadcrumbList on articles | sitemap (populated only) |
| `/tag/affordable-housing` | 200 | tag name (+ page N) | /tag/slug (+ ?page=N) | index/follow (empty archives noindex) | branded fallback | — | sitemap (populated only) |
| `/author/editorial-desk` | 200 | author name (+ page N) | /author/slug (+ ?page=N) | index/follow (empty archives noindex) | branded fallback | — | sitemap (populated only) |
| `/news/[slug]` | 200 | headline | self or editor override | index/follow (or noindex) | og/jpg 1200×630 | NewsArticle + BreadcrumbList | sitemap |
| `/news-sitemap.xml` | 200 | — | — | — | — | — | `en` language, 2-day window |
| `/sitemap.xml` | 200 | — | — | — | — | — | noindex/drafts excluded, deduped |
| `/rss.xml` | 200 | — | — | — | — | — | `en` language |

All values confirmed by inspecting built server output and local fixtures; `localhost:3101` used for browser tests.

## 3. Implementation status by issue

### Canonical URL source of truth — `lib/site.ts`
- Added `canonicalUrl(path)`: builds absolute canonicals only from `NEXT_PUBLIC_SITE_URL`, never the request host or forwarding headers. Strips trailing slashes; root stays `/`.
- Added `safeCanonical(input, fallbackPath)`: resolves editor `seo.canonicalUrl` to a same-origin absolute URL. Cross-domain, unsafe schemes, userinfo, malformed input, and missing values fall back to the page's self-canonical path without editing existing rows. Supports intentional same-site consolidation to a distinct valid canonical.
- Applied to home (`/`), Latest (page-aware, keeps `?page=N`), section/tag/author (self-canonical), About, Privacy, and articles (`safeCanonical(article.seo.canonicalUrl, /news/slug)`).
- Preserves the canonical used by Copy link/social sharing under UTM/share params (query strings excluded from canonical metadata, source links kept separate).

### Metadata — pages
- Homepage: title, description, single canonical, OG URL/title/description, X card, `en-KE` HTML/`en_KE` OG locale, `max-image-preview:large`.
- Latest: own title/description/canonical per page, H1, page-aware canonical.
- Article: `safeCanonical` for editor override, own OG/X card, `noindex` respected, branded `og/[slug]` fallback versioned by `updatedAt`.
- About/Privacy: own titles/descriptions/canonicals.
- One brand suffix via the root title template `%s | Sauti Mtaani News`.

### H1 and navigation
- Homepage and Latest now render a server-side H1. Real navigation links preserved in server-rendered HTML.
- Pagination on `/latest`, `/section/[slug]`, `/tag/[slug]` and `/author/[slug]` using the existing crawlable Pagination control. Each page after page 1 has a self-canonical with `?page=N` and matching sharing URL. `?page=1`, invalid, repeated and very large inputs normalise predictably; a valid page number beyond the result set returns a genuine 404.
- Empty active sections/topics/authors remain navigable but are noindex and excluded from the general sitemap until they have published articles.

### Structured data
- Homepage: `WebSite` entity named Sauti Mtaani News with canonical homepage URL and `NewsMediaOrganization` publisher.
- Article: one `NewsArticle`, one `BreadcrumbList`, `NewsMediaOrganization` publisher with stable `@id`, visible headline/canonical/description/language/sections, named authors as `Person`, Editorial Desk as `Organization`, `datePublished`/`dateModified` in agreement, correction data preserved.
- JSON-LD blocks validate (parseable, safe HTML escaping, no duplicate entities).

### Sitemaps and feeds
- `/sitemap.xml`: absolute URLs for public indexable canonical articles/templates; excludes drafts, scheduled/future, archived, noindex, errors, duplicates, private routes; empty author/tag/section archives omitted until populated; deduped; deterministic order by `updatedAt`; paginates all repository pages so the API row limit cannot truncate; real `lastModified`; no cosmetic priority/changefreq.
- `/news-sitemap.xml`: Google News namespace, real publisher name, `en` language, eligible articles in preceding two days, eligibility before truncation, paginates all pages, 1,000-entry cap, valid XML when zero fresh articles, upstream failure returns 500 (not a misleading empty sitemap).
- `/rss.xml`: `en` language, stable permaLink GUIDs, canonical published URLs, original publication dates, section names, sorted items, XML escaping, enclosure only where public media URL/type/length accurate.

### robots.txt
- Existing rules preserved; search/`/api/`/admin/publishing/preview disallowed; both sitemap lines exposed; host set.

## 4. Commands and results

- `npm ci` — dependencies installed (next@16.5.2, eslint-config-next@16.5.2 preserved)
- `npm run typecheck` — `tsc --noEmit` passed
- `npm run lint` — 0 errors (4 pre-existing warnings unrelated to this change)
- `npm test` — 80 tests passed across 14 files, including 8 new canonical-URL tests
- `npm run build` — Next.js 16.5.2 production build succeeded; all 35 routes generated
- Local fixture mode: `NEWS_DATA_SOURCE=filesystem`; `NEXT_PUBLIC_SITE_URL=http://localhost:3101`
- Browser/e2e: Playwright config targets `localhost:3101`; production-build smoke run not executed in this session (infrastructure), marked as outstanding below.

## 5. Owner-supplied configuration and rollout checklist

- `SITE.contactEmail` and `SITE.editorialEmail` in `lib/site.ts` are empty; contact renders a desk-only fallback. Owner must supply a verified public editorial address (or confirm none) before launch.
- No verified News profile URLs added to `sameAs`; owner must confirm any social profiles represent this newsroom.
- Previously published images require a separately authorized production backfill to regenerate derivatives from private originals; local dry-run with fixtures verified the promotion path.
- Promotion/rollback checklist: smoke homepage order, Latest, permissions (anon/staff/contributor), canonical consistency, feeds, share previews, Google Search Console (URL-prefix property `https://news.sautimtaani.site`, submit `/sitemap.xml` and `/news-sitemap.xml`).

Production operations remain pending owner review and approval.

## 6. Outstanding issues

- Playwright production-build e2e suite (`PLAYWRIGHT_PRODUCTION_BUILD=1`) not yet run against the built server; browser screenshots and mobile/lab performance evidence not captured.
- Field Core Web Vitals (CrUX/Search Console) not measured; only local build passed.
- Local RLS integration check against an actual Supabase instance not performed (no local Supabase available); role enforcement verified by code review and mocked repository behaviour only.
