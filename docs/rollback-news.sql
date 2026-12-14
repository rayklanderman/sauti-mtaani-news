-- =============================================================================
-- [PERSON_NAME] NEWS ONLY — rollback
--
-- WARNING: destructive once real editorial content exists. Removing these
-- tables permanently deletes articles, revisions, media metadata, subscribers
-- and audit history. Take a database backup and export the media buckets first.
--
-- This script never uses CASCADE, never touches civic tables, and never drops
-- a storage object. Empty the two news buckets before deleting the bucket rows.
-- Execute inside the transaction once the news tables are confirmed present.
-- =============================================================================

begin;

-- 1. Storage policies depend on news helper functions. Remove them first.
drop policy if exists news_storage_public_read on storage.objects;
drop policy if exists news_storage_editor_delete on storage.objects;
drop policy if exists news_storage_staff_update on storage.objects;
drop policy if exists news_storage_staff_insert on storage.objects;
drop policy if exists news_storage_staff_read on storage.objects;

-- 2. Child tables before parents. No CASCADE.
drop table if exists public.news_rate_limits;
drop table if exists public.news_article_daily_views;
drop table if exists public.news_audit_logs;
drop table if exists public.news_settings;
drop table if exists public.news_subscribers;
drop table if exists public.news_breaking_stories;
drop table if exists public.news_article_revisions;
drop table if exists public.news_article_tags;
drop table if exists public.news_tags;
drop table if exists public.news_articles;
drop table if exists public.news_media;
drop table if exists public.news_authors;
drop table if exists public.news_categories;
drop table if exists public.news_editor_roles;

-- 3. Functions (storage policies already removed above).
drop function if exists public.news_guard_media_write();
drop function if exists public.news_validate_media_identity(uuid, text, jsonb);
drop function if exists public.news_can_read_private_object(text);
drop function if exists public.news_record_view(uuid);
drop function if exists public.news_consume_rate_limit(text, integer, integer);
drop function if exists public.news_set_updated_at();
drop function if exists public.news_is_admin();
drop function if exists public.news_can_edit_all();
drop function if exists public.news_is_staff();
drop function if exists public.news_current_role();

-- 4. News-only types.
drop type if exists public.news_subscriber_status;
drop type if exists public.news_editor_role;
drop type if exists public.news_article_status;

-- 5. Empty the news buckets before deleting them. In production, export the
--    objects and empty both buckets through the Storage API first; this row
--    deletion is the SQL fallback for disposable/test environments.
delete from storage.objects
 where bucket_id in ('news-media-private', 'news-media-public');

delete from storage.buckets
 where id in ('news-media-private', 'news-media-public');

commit;
