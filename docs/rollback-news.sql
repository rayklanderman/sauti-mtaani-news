-- ROLLBACK for SAUTI MTAANI NEWS ONLY. Do not run unless reverting the news platform.
-- This never touches civic tables. Review before use.
begin;
drop function if exists public.news_publish_due();
drop function if exists public.news_record_view(uuid, date);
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
drop function if exists public.news_set_updated_at();
drop function if exists public.news_is_admin();
drop function if exists public.news_can_edit_all();
drop function if exists public.news_is_staff();
drop function if exists public.news_current_role();
drop type if exists public.news_subscriber_status;
drop type if exists public.news_editor_role;
drop type if exists public.news_article_status;
-- Empty storage buckets only; objects must be removed first by an administrator.
delete from storage.buckets where id in ('news-media-private','news-media-public');
commit;
