# Operations and recovery

**Project:** Supabase `tdslxshxvcmxsbgnrjkk` (shared with the Sauti Mtaani civic
platform), Vercel project serving `news.sautimtaani.site`.

## Boundaries

The news platform owns only `public.news_*` tables, the `news_*` functions and
types, and the `news-media-private` / `news-media-public` buckets. Never alter
civic tables, voting functions, rankings, auth settings or civic permissions as
part of a news change. Verify the civic site still returns HTTP 200 after any
database work.

## Backups before a change

1. Take a dashboard backup/PITR marker immediately before applying a migration.
2. Dump news data independently:
   `pg_dump "$DATABASE_URL" --schema=public --table='public.news_*' --data-only`
3. Export both storage buckets (originals are irreplaceable; derivatives can be
   regenerated from originals with the Sharp pipeline).

Never restore the whole shared database to undo a news-only change; that would
roll back civic data too.

## Rolling back the news schema

`docs/rollback-news.sql` drops the storage policies, then child → parent tables,
functions, types, objects and both buckets. No `CASCADE`, no wildcards. It was
verified to leave civic fixture rows intact. Run it only during a declared
incident and only after the backups above.

`0006_tighten_default_grants.sql` is not applied yet; it changes grants on
objects the rollback drops, so the rollback does not depend on it.

## Publishing

- Editors and administrators publish from the article editor. Media is promoted
  before the status transition; a failure leaves the article unpublished.
- Scheduled stories are published by `GET /api/cron/publish` with
  `Authorization: Bearer $CRON_SECRET`. Configure a Vercel Cron every five
  minutes. A 401 means the secret is missing or wrong; a 500 means the run threw
  and will retry on the next tick.
- Archiving withdraws public derivatives for media used only by that article.

## Media

- Uploads are private and rights-gated. Only whitelisted derivative keys of an
  asset-owned `original.*` path can be promoted.
- A published article's media cannot be deleted; remove or replace the reference
  first.
- If a public image 404s, check that the asset is `is_public`, that derivatives
  exist in `news-media-public`, and that `publicStorageUrl()` points at the same
  project.

## Staff access

- Provision with `npm run admin:create -- --email … --role … --name … --password …`.
- Deactivate by setting `is_active = false` in `news_editor_roles`; the storage
  owner fallback requires an active role, so access ends immediately.
- There is no public registration. Do not grant news roles from civic admin
  membership.

## Secrets

`NEWS_SESSION_SECRET`, `NEWS_IP_HASH_SALT`, `CRON_SECRET` and
`SUPABASE_SERVICE_ROLE_KEY` are server-only. Rotating the session secret signs
everyone out; rotating the cron secret requires updating the cron job. Never
place these in `NEXT_PUBLIC_*` variables or print them in logs.

## Known pending items

- `0006` grant tightening awaits approval (exact SQL and checksum in
  `docs/migration-readiness.md`).
- `SUPABASE_SERVICE_ROLE_KEY` must be present in the Vercel environment for
  audits, newsletter storage, promotion and view aggregation.
- Password recovery requires the Supabase Auth redirect allowlist to include
  `https://news.sautimtaani.site/auth/callback` before reset emails are enabled.
