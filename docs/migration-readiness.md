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
| Functions | 10 (`news_current_role`, `news_is_staff`, `news_can_edit_all`, `news_is_admin`, `news_set_updated_at`, `news_guard_media_write`, `news_consume_rate_limit`, `news_record_view`) |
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

---

## 8. Final pre-migration corrections (round 2)

### Grant isolation
`0005_grants.sql` now contains **only named news objects**. Removed:
`GRANT ALL ON ALL TABLES IN SCHEMA public` and schema-wide sequence grants. The only sequence grant is `news_audit_logs_id_seq` to `service_role`. No schema-wide `GRANT USAGE`, no default privileges, no civic object changes. The isolated suite captures a restricted `civic_secret` table and the public schema ACL before migration and asserts both are byte-identical afterwards.

### Private storage ownership
`news_can_read_private_object(name)` resolves ownership through `news_media.uploaded_by` first, with `storage.objects.owner` only as a fallback for freshly uploaded, not-yet-registered objects. This handles service-role uploads whose owner is null. Contributors read only their own assets, editors read all, civic users read none. Read, update and delete policies all use the same helper.

### Promotion trust boundary
`assertPromotable()` validates every promotion: rights must be `owned`/`licensed`/`cc-by`/`public-domain`; `storage_path` must be this asset's `original.*`; keys must be `hero|medium|thumb|og|avif`; paths must equal `<asset-id>/<expected-filename>`; originals cannot be disguised. A database trigger (`news_validate_media_identity`) enforces the same identity rules for every writer, including the service role.

### Publication ordering
`publishDueArticles()` now promotes every declared image **before** the article status transition. The transition uses `publishIfScheduled()`, a conditional `UPDATE ... WHERE status='scheduled'`, so concurrent workers cannot both publish. A failed promotion leaves the article scheduled and logs `article.publish_failed`; no partial article becomes public. Audit entries are written only by the winning transition. Cache invalidation runs after success. This is explicitly **not atomic** across storage and database; the ordering and conditional transition make it retry-safe, not transactional. Withdrawal clears public URLs, deletes public derivatives and unpublishes the media flags.

### Final validation (round 2)
- **35/35 database authorization assertions** (24 previous + 11 new).
- New passes: civic relation ACLs unchanged; public schema ACL unchanged; ordinary user has no `civic_secret` privilege; civic user cannot read private news media; contributor one reads own object; contributor one cannot read contributor two's object; editor reads all; anonymous reads public-bucket object; cross-asset storage path rejected; original disguised as derivative rejected; cross-asset variant update rejected.
- **6/6 rollback checks** still pass (bucket objects cleared first, then buckets).
- **13/13 unit tests** (media cache, production fail-closed, promotion policy).
- `tsc` and `next build` pass.

### Backups (observed, not assumed)
The shared project reports `wal_level=logical`, `archive_mode=on`, last archived `2026-12-14 11:11:50Z`, database size 14 MB. Continuous archiving is active, but the **plan's PITR retention and dashboard backup schedule cannot be verified through SQL**. Confirm in the [PERSON_NAME] dashboard before applying. Practical recovery: dashboard backup/PITR marker, plus a nightly logical dump of `news_*` tables and an export of both buckets. Never restore the whole shared database to roll back news objects.

### Migration checksums (SHA-256)
```
0001 523981a05e25016b7f7019c3d312402eb264beb1200aae062b375af215c9ec76
0002 75a5a977d0ecfb1af32083d0d906686bc5def5f14f86fad3ee39436daf58ef37
0003 6a272f29efc816498aa1a48a0ccefd33dcc04ead2c438d127967ecdb4dee26d6
0004 38064a201b4e9e1a56c79e4c8cf038eb1155bade3fe62f7ad2053fd4d895340e
0005 0ed4478d05e16c41c4fde0c508d8147108833c89132afc2a1b7380524ca94b6d
```

### Remaining migration-specific blockers
1. Explicit approval of this exact set.
2. `SUPABASE_SERVICE_ROLE_KEY` for promotion, audit, newsletter and view aggregation.
3. Administrator email to provision after the tables exist.
4. Real Storage API integration test not run: the suite uses Postgres with Supabase-shaped auth/storage tables, not a full local Supabase stack (PostgREST + Storage). Disclosed, not claimed.
5. PITR retention must be confirmed in the dashboard.

