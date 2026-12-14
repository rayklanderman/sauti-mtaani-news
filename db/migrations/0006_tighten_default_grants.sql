-- =============================================================================
-- Sauti Mtaani News — 0006: remove Supabase default-privilege overlay
--
-- NOT APPLIED. Prepared for approval because it changes the reviewed grant set.
--
-- Why: the project's default privileges (pg_default_acl) grant
--   arwdDxtm  (INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER,
--             MAINTAIN) on every new public table to anon, authenticated and
--             service_role, and rwU on every new sequence.
-- 0005 only ADDS grants, so the effective ACL on news tables currently equals
-- the civic baseline. RLS blocks row DML, but TRUNCATE, REFERENCES, TRIGGER and
-- MAINTAIN are not RLS-protected.
--
-- This migration removes the overlay from news objects only, then re-applies
-- exactly the intended grants. Civic objects, schema ACLs and default
-- privileges themselves are unchanged.
-- =============================================================================

revoke all on
  public.news_articles,
  public.news_categories,
  public.news_authors,
  public.news_media,
  public.news_tags,
  public.news_article_tags,
  public.news_article_revisions,
  public.news_breaking_stories,
  public.news_subscribers,
  public.news_settings,
  public.news_audit_logs,
  public.news_article_daily_views,
  public.news_editor_roles,
  public.news_rate_limits
from anon, authenticated;

revoke all on sequence public.news_audit_logs_id_seq from anon, authenticated;

-- Intended public read surface.
grant select on
  public.news_categories,
  public.news_authors,
  public.news_media,
  public.news_articles,
  public.news_tags,
  public.news_article_tags,
  public.news_breaking_stories,
  public.news_settings
to anon;

-- Intended authenticated surface (RLS still decides every row).
grant select, insert, update on
  public.news_articles,
  public.news_categories,
  public.news_authors,
  public.news_media,
  public.news_tags
to authenticated;

grant select, insert, delete on public.news_article_tags to authenticated;
grant select, insert on public.news_article_revisions to authenticated;
grant select, insert, update, delete on public.news_breaking_stories to authenticated;
grant select, update on public.news_subscribers to authenticated;
grant select, insert, update on public.news_settings to authenticated;
grant select on public.news_audit_logs to authenticated;
grant select on public.news_article_daily_views to authenticated;
grant select, insert, update, delete on public.news_editor_roles to authenticated;
