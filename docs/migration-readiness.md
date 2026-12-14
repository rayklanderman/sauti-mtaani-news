# Migration readiness — [PERSON_NAME] News

**Target:** shared [PERSON_NAME] project `tdslxshxvcmxsbgnrjkk` ([PERSON_NAME] [ADDRESS])
**Scope:** news-only, additive.
**Status:** remediation complete; production migration **not applied**; awaiting explicit approval.

---

## 1. Security remediation

| ID | Finding | Fix |
|---|---|---|
| P0 | Anonymous execution of scheduled publishing | `news_publish_due()` removed entirely. Publishing now runs only in `lib/publishing.ts` behind `CRON_SECRET` + the service role. It promotes media, writes audit and revalidates caches. |
| P0 | Staff could write to the public bucket | Public bucket has **no authenticated INSERT/UPDATE/DELETE policy**. Only the service role (RLS bypass) can place promoted derivatives. Private bucket writes are owner-or-editor. |
| P0 | Contributors could flip media publication fields | `news_guard_media_write` trigger forces `is_public=false`, `published_at=null`, `uploaded_by=auth.uid()` for contributors, blocks publication-field changes, and blocks mutation of storage identity for all authenticated users. |
| P0 | Originals could receive public cache headers | Single `mediaCacheControl(isPublic, isOriginal)` decision point; originals and drafts always `private, no-store`. Covered by unit tests. |
| P1 | Contributors could read other contributors' unpublished work | Article, article-tag, media, revision and ticker read policies now scope contributors to their own rows; editors/admins retain full access. |
| P1 | View RPC callable by anon/authenticated | `news_record_view(uuid)` has no anonymous grant, validates publication, derives the UTC day server-side, and is executable only by `service_role`. |
| P1 | In-memory rate limiting only | Added `news_rate_limits` + `news_consume_rate_limit()` (service-role only). The view API uses it per hashed IP. |
| P1 | Filesystem fallback in production | `resolveDataSource()` now throws in production when [PERSON_NAME] config is absent. Filesystem requires an explicit dev/test setting (or a deliberate preview opt-in). |
| P1 | Rollback ordering | Storage policies are dropped first, tables in child→parent order, then functions, then types, then buckets. No CASCADE, no wildcards, no civic objects. |

## 2. Exact object set

| Metric | Count |
|---|---|
| `news_*` tables | **14** (12 editorial tables + `news_article_daily_views` + `news_rate_limits`) |
| Table RLS policies | 37 |
| Storage policies (news-owned) | 5 |
| Functions | 8 (`news_current_role`, `news_is_staff`, `news_can_edit_all`, `news_is_admin`, `news_set_updated_at`, `news_guard_media_write`, `news_consume_rate_limit`, `news_record_view`) |
| Enum types | 3 |
| Storage buckets | 2 (`news-media-private`, `news-media-public`) |

The earlier "12 tables" figure counted only the editorial tables and omitted the two aggregate/support tables.

## 3. Isolated validation

**Environment:** disposable `postgres:16-alpine` container (`smn-test-db`), destroyed after the run. Bootstrap recreates the [PERSON_NAME] surface the schema depends on: `anon`/`authenticated`/`service_role`, `auth.uid()` from JWT claims, `auth.users`, `storage.buckets`, `storage.objects` with RLS. A `civic_polls` fixture stands in for existing civic objects.

**Command sequence (all exit 0):**

```
bootstrap.sql
0001_extensions_and_types.sql
0002_core_tables.sql
0003_rls_policies.sql
0004_storage_analytics.sql
0005_grants.sql
fixtures.sql
security-tests.sql
```

**24/24 authorization assertions passed**, including:

```
PASS: anonymous sees only the published article
PASS: anonymous sees no unpublished media
PASS: ordinary civic user has no newsroom role
PASS: ordinary civic user reads only published articles
PASS: contributor sees own draft plus published
PASS: contributor cannot see another contributor draft
PASS: contributor cannot see tags of another draft
PASS: contributor cannot see revisions of another draft
PASS: contributor cannot publish an article
PASS: contributor cannot schedule an article
PASS: contributor cannot grant themselves a role
PASS: contributor cannot upload into the public bucket
PASS: contributor cannot set media is_public
PASS: contributor cannot overwrite another contributor media
PASS: contributor cannot execute view aggregation
PASS: contributor cannot execute the rate limiter
PASS: anonymous cannot execute view aggregation
PASS: anon has no EXECUTE grant on view aggregation
PASS: authenticated has no EXECUTE grant on view aggregation
PASS: no anonymous database publishing function exists
PASS: administrator reads all article states
PASS: administrator reads all media
PASS: civic fixture table remains intact
PASS: civic object still exists after news migrations
```

**Rollback validation** (`rollback-news.sql` then `rollback-check.sql`) — exit 0:

```
PASS: civic fixture rows survive rollback
PASS: news_articles removed
PASS: daily views removed
PASS: privileged functions removed
PASS: news policies removed
PASS: news buckets removed
```

**Application tests:** `npx vitest run` → 2 files, 7 tests passed (media cache policy + production data-source fail-closed). `npx tsc --noEmit` passes.

## 4. Production baseline (read-only, before migration)

| Object | Current |
|---|---|
| public tables | 26 |
| public RLS policies | 9 |
| public functions | 8 |
| storage buckets | 0 |
| storage policies | 0 |

Expected after migration: tables 40, public policies 46, functions 16, buckets 2, storage policies 5. Any deviation should block cutover.

## 5. Backup and recovery

1. Take a [PERSON_NAME] dashboard backup / PITR marker immediately before applying.
2. Export `pg_dump --schema-only` for comparison.
3. Apply `0001`–`0005` in one reviewed window; run the authorization suite against a **read replica or staging project** first where available.
4. If rollback is required before real content exists, run `docs/rollback-news.sql`.
5. Once real content exists, dropping tables is destructive: export articles, revisions, media metadata and audit rows first; export both buckets before deleting bucket rows.

## 6. Outstanding blockers

1. **Approval** of the revised migration set.
2. **`SUPABASE_SERVICE_ROLE_KEY`** — required only for: audit inserts, newsletter subscriber writes, media promotion into the public bucket, and service-role view aggregation. Reading the public site and editor-authenticated storage access do not need it.
3. **Administrator email** to insert into `news_editor_roles` after tables exist. No public newsroom registration.
4. Production auth Site URL allowlist entries for `/auth/callback` and `/auth/reset-password` (to be done in the dashboard, not by SQL).
5. Media promotion is implemented but unexercised end-to-end until a disposable bucket fixture is available; the bucket policies and trigger behaviour are tested.

## 7. Not done in this pass

- Tiptap editor and create/edit/publish UI (next development task).
- Media library UI and upload endpoint.
- Second PAP article import.
- Playwright end-to-end suite.
- Deployment/Vercel/Cloudflare documentation.
