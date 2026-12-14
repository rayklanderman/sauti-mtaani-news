# Migration readiness and applied result

**Project:** `tdslxshxvcmxsbgnrjkk` — `https://tdslxshxvcmxsbgnrjkk.supabase.co`
**Applied:** 2026-12-14, migrations `0001`–`0005`, via Supabase MCP, in order.
**Not applied:** `0006_tighten_default_grants.sql` (see below, awaiting approval).

## Preflight (read-only, before any write)

| Check | Result |
| --- | --- |
| Project URL | `https://tdslxshxvcmxsbgnrjkk.supabase.co` — matches |
| Existing news tables / policies / functions | 0 / 0 / 0 |
| Existing news buckets / storage policies | 0 / 0 |
| Baseline public tables | 23 |
| Baseline public policies | 9 |
| Baseline public functions | 8 |
| Baseline enums | 0 |
| `storage.objects` policies | 0 (nothing to bypass the news buckets) |
| `wal_level` / `archive_mode` | `logical` / `on` |
| Public schema ACL | captured; unchanged after migration |
| Civic relation ACLs | captured for all 23 tables + 3 views; unchanged after migration |

Private storage INSERT requires `bucket_id = 'news-media-private'` **and**
`news_is_staff()`; there is no authenticated INSERT policy on the public bucket,
so contributors cannot write to it. A deactivated `news_editor_roles` row fails
`news_is_staff()`, and the storage-owner fallback in
`news_can_read_private_object()` is now gated on that same active role.

## Applied checksums (SHA-256)

```
0001  523981a05e25016b7f7019c3d312402eb264beb1200aae062b375af215c9ec76
0002  b7c0e0ec9d61e2eb6d10171a383da09739035a82794d028fb63d9328676a9c34
0003  3726e32e24f216a6726b9bd3d4552117a823d82c08a286217d5013375ad251d0
0004  38064a201b4e9e1a56c79e4c8cf038eb1155bade3fe62f7ad2053fd4d895340e
0005  267ba79d9effa55ccfe0c040570468540a7eadfb93253e7dc8ee250d3c360532
```

`0002` changed after review (EXECUTE grant for `news_validate_media_identity`);
`0003` changed (owner fallback gated on active staff role); `0005` changed
(header text only). All three changes were validated in the isolated suite
before the production apply.

## Post-migration verification

| Object | Expected | Actual |
| --- | --- | --- |
| Public tables | 23 + 14 = 37 | 37 |
| Public policies | 9 + 37 = 46 | 46 |
| Public functions | 8 + 10 = **18** | 18 |
| Enums | 3 | 3 |
| Buckets | 2 | 2 |
| Storage policies | 5 | 5 |
| News tables without RLS | 0 | 0 |
| Civic ACLs | unchanged | unchanged |
| Public schema ACL | unchanged | unchanged |
| Civic site | HTTP 200 | 200 |

No content was seeded and no users were provisioned.

## Outstanding security correction (`0006`, not applied)

Supabase's default privileges grant `arwdDxtm` (including **TRUNCATE**,
REFERENCES, TRIGGER, MAINTAIN) on every new `public` table to `anon`,
`authenticated` and `service_role`, and `rwU` on new sequences. `0005` only adds
grants, so the effective ACL on news tables equals the civic baseline, and
`anon` can `TRUNCATE` a news table. RLS blocks row DML and PostgREST exposes no
TRUNCATE route, so this is not remotely reachable today, but it is wider than
the least-privilege intent.

`0006_tighten_default_grants.sql` (SHA-256
`6ef0f461beba5f100d6d96dead062e52557f353a71254268646da1b8a1ca90a8`) revokes
that overlay on news objects only and re-applies the intended grants. It is
prepared and **not applied**, because it changes the reviewed grant set.

## Rollback

`docs/rollback-news.sql` drops storage policies, then child→parent tables,
functions, types, objects and buckets (no CASCADE, no wildcards). Verified:
6/6 assertions, including civic fixture rows surviving. It does not need to
touch `0006`, which only changes grants on objects the rollback drops.

## Validation summary

- 37/37 database authorization assertions (see `docs/tests/`).
- 6/6 rollback assertions.
- 17/17 unit tests.
- `tsc --noEmit` clean, `next build` clean.

## Backups

`archive_mode=on`, `wal_level=logical`, last archived `2026-12-14 11:11:50Z`,
database 14 MB. PITR retention and the dashboard backup schedule cannot be read
from SQL; confirm in the Supabase dashboard. Practical recovery: dashboard
backup/PITR marker immediately before a change, plus a nightly logical dump of
`news_*` tables and an export of both buckets. Never restore the whole shared
database to roll back news objects.

## Disclosures

- The full local Supabase stack (PostgREST + Storage API) was not run. RLS and
  policies were exercised in a disposable PostgreSQL 16 container that mimics
  `auth.uid()`, `storage.objects` and service-role null owners.
- `0006` is pending approval.
- Production still needs `SUPABASE_SERVICE_ROLE_KEY` in the app environment for
  audit writes, newsletter storage, media promotion and view aggregation.
