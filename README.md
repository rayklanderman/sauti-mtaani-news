# Sauti Mtaani News

Editorial news platform for governance, development and community reporting in Kenya.
Published at [https://news.sautimtaani.site/](https://news.sautimtaani.site/). It shares a Supabase project with the
Sauti Mtaani civic platform but uses its own `news_*` tables, roles, buckets and
policies; it never reads or writes civic data.

## Stack

- Next.js 16 (App Router), React 19, Tailwind CSS 4
- Supabase (Postgres, Auth, Storage) in production; a JSON filesystem store for local work
- Tiptap rich-text editor, Sharp image pipeline, Playwright end-to-end tests

## Local development

```bash
npm install
cp .env.example .env.local   # optional: filesystem mode works with no configuration
npm run dev
```

Filesystem mode is the default when Supabase is not configured. Data lives in
`.data/db/news.json`, media in `.data/media`, and the site reports the state honestly
rather than falling back silently in production.

Staff sign-in at `/admin/login`:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `NEWS_DEV_ADMIN_EMAIL` (default `dev-admin@sauti.local`) | `NEWS_DEV_ADMIN_PASSWORD` (default `sauti-news-dev-2026`) |
| Editor | `editor@sauti.local` | `NEWS_DEV_EDITOR_PASSWORD` |
| Contributor | `contributor@sauti.local` | `NEWS_DEV_CONTRIBUTOR_PASSWORD` |

Seed the editorial foundation and the imported draft:

```bash
npm run seed         # idempotent; creates categories, tags, authors, settings
npm run seed:reset   # removes and re-imports the migrated draft
```

## Environment

Copy `.env.example`. Public values are safe in the browser; everything else is
server-only and must never be committed or prefixed with `NEXT_PUBLIC_`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin, e.g. `https://news.sautimtaani.site` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key used by the browser and server client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only: publishing, media promotion, auditing, views |
| `NEWS_SESSION_SECRET` | 32+ random characters for local session cookies/preview tokens |
| `NEWS_IP_HASH_SALT` | Independent random salt for IP hashing |
| `CRON_SECRET` | Bearer token for `/api/cron/publish` |
| `NEWS_DATA_SOURCE` | Force `filesystem` or `supabase`; leave empty to auto-detect |
| `NEWS_MEDIA_DIR` / `NEWS_DATA_DIR` | Filesystem mode paths (default `.data/media`, `.data/db`) |

## Database

Migrations live in `db/migrations` and are applied in order (`0001`–`0005` are
applied to production; `0006_tighten_default_grants.sql` is prepared and pending
approval). See `docs/migration-readiness.md` for checksums, preflight results and
the exact grant changes. Never apply a news migration with changes to civic tables.

Provision a newsroom account (creates the Supabase Auth user and the role mapping):

```bash
npm run admin:create -- --email editor@example.org --role editor \
  --name "News Editor" --password "<long initial password>"
```

There is no public registration and civic administrators get no news access
automatically.

## Editorial workflow

- `/admin/articles` lists drafts, review, scheduled, published and archived stories.
- `/admin/articles/new` and `/admin/articles/[id]/edit` use the Tiptap editor for
  rich text, tables, photo figures, YouTube/social embeds, stat panels, pull quotes,
  sources and SEO/social preview.
- Saving is a draft. Editors and administrators can submit for review, schedule,
  publish, archive or delete; contributors can write and submit.
- Media is uploaded privately, with rights recorded. Publishing promotes only
  approved derivatives (`hero`, `medium`, `og`, `thumb`, `avif`) to the public
  bucket. Private originals stay private and unpublished media stays out of the
  public site.
- Scheduled publication runs through `GET /api/cron/publish` with
  `Authorization: Bearer $CRON_SECRET`. Configure a Vercel Cron (for example every
  five minutes) against that path.

## Tests

```bash
npm run typecheck
npm run lint
npm test             # unit tests
npm run test:e2e     # Playwright, isolated filesystem store in .data/e2e
npm run build
```

Database authorization and rollback assertions are documented in `docs/tests/`.

## Deployment

Vercel project with the environment variables above. The production build fails
closed if Supabase is not configured. Scope the Supabase and service-role
variables to Production only (or enable Vercel Deployment Protection) so
unrestricted preview deployments never reach the production database; leave
`NEWS_DATA_SOURCE=filesystem` for Preview if previews need to run without it.
`news.sautimtaani.site` is added to the existing Vercel project; the DNS record
it returns is the only change made to the civic zone (never the root, `www`,
nameservers or email records).

## Recovery and operations

See `docs/operations.md` for backups, rollback, publishing checks and incident
steps, and `docs/migration-readiness.md` for the applied migration record.

