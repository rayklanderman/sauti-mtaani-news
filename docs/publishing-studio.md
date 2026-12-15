# Sauti Mtaani Publishing Studio — operations

Workspace: `https://news.sautimtaani.site/publishing` (login via `/admin/login`, returns to the Studio).

## Editorial flow

1. **Research** (`/publishing/research`): natural-language instruction + window/depth.
   Firecrawl searches web/news sources and returns full page markdown; Groq
   (`openai/gpt-oss-120b`, JSON mode) extracts proposed stories with claim-level
   verification states. Model-supplied URLs are dropped unless they were actually
   retrieved. Headlines are compared with published Sauti Mtaani articles
   (new / already covered / new developments / potential duplicate).
2. **Prepare**: selecting stories creates ordinary CMS drafts through the existing
   repository (Tiptap JSON, category, tags, SEO fields, source links, cleared
   library photo as featured). Edit them in the newsroom editor as usual.
3. **Approve, then publish** (`/publishing/articles/[id]`): approval stores a SHA-256
   hash of the exact revision. Publishing re-checks the hash, claim states,
   media rights/storage, duplicate featured/body photos and placeholders via the
   shared service in `lib/publishing.ts` (`publishArticleById`) — the same path the
   manual CMS publish button now uses. After publishing, the public URL is fetched
   and checked; sitemap/RSS/news-sitemap pick the article up automatically.

Photographs found online are candidates only (`rights: unknown`). Publishing blocks
uncleared media at the storage trust boundary (`lib/media/promotion-policy.ts`).
Clear rights in Media, upload an owned photo, or publish without a photo (a branded
social card is generated at `/og/<slug>`).

## Configuration (server env only, never committed)

See `.env.example`: `NEWS_AI_ENABLED`, `GROQ_API_KEY`, `NEWS_AI_MODEL`,
`FIRECRAWL_API_KEY`, `NEWS_AI_SEARCH_PROVIDER`, per-job and daily limits.
Research stays disabled until enabled and both keys are present. The Studio
Settings page shows booleans only — never key material. Set the same variables
in Vercel for production.

## Database

Migration `db/migrations/0007_publishing_studio.sql` creates
`news_research_sessions` and `news_ai_usage` with RLS (staff read/write their own
sessions; editors read all). Applied to the production Supabase project on
2026-12-15 after explicit approval; verified RLS on, five policies, no `anon`
privileges, and least-privilege grants for `authenticated`. In local filesystem
mode sessions persist under `.data/` instead.

Research runs as one bounded server action (max searches/sources/images and a
daily token ceiling enforced server-side). Sessions persist at every stage, so a
closed browser loses nothing; follow-up instructions start a linked session that
carries the earlier instruction, headlines and source URLs as context.
`shortcut: no background queue — jobs are bounded synchronous steps with durable
state; upgrade to a queue worker only if research outgrows the serverless time limit.`

## SEO surfaces

- `/sitemap.xml` (eligible published content), `/news-sitemap.xml` (last 2 days),
  `/rss.xml` — all generated from the repository at request time, no redeploy needed.
- Article metadata: canonical, Open Graph article tags, Twitter large card,
  image alt text. Articles without cleared photography use `/og/<slug>`
  (1200×630 branded PNG, versioned by `updatedAt`; 404 for drafts).
- JSON-LD: `NewsArticle` + `BreadcrumbList`, `<` escaped against injection.
- `/publishing/*` and `/admin/*` are disallowed in robots.txt and `noindex`.
- Google Search Console: submit `sitemap.xml` and `news-sitemap.xml` for the
  `news.sautimtaani.site` property (domain property on `sautimtaani.site` may
  already cover it). No Indexing API is used for news articles.

## Safety guarantees

- Source text is untrusted: prompts forbid following instructions inside it, and
  the model has no publishing authority, no SQL/tool access and no service-role key.
- Direct URL fetching validates scheme/credentials and blocks private, loopback,
  link-local and cloud-metadata addresses (`assertPublicUrl`).
- Publication is idempotent: re-publishing an already-published article is a no-op.
- Every research run, draft preparation, approval and publication writes an
  audit-log entry (`news_audit_logs`).

## Regression notes (baseline verified 2026-12-15)

- Production column is `is_breaking` (not `is_breaking_candidate`); the Supabase
  repository maps it correctly — covered by a schema-contract unit test.
- `/news-sitemap.xml` previously returned 404 while robots.txt advertised it; fixed.
- Featured/body duplicate photos are now blocked at publish validation in both
  the manual CMS and the Studio.
