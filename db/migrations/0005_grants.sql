-- =============================================================================
-- [PERSON_NAME] News — 0005: explicit least-privilege grants
--
-- NO schema-wide grants. NO ALL TABLES statements. NO default privileges.
-- Only the named news objects below are touched. Existing civic objects,
-- sequences, functions and schema ACLs are left exactly as they were.
-- =============================================================================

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

-- Service role: named tables only. No "ALL TABLES IN SCHEMA".
grant select, insert, update, delete on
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
to service_role;

-- The only news-owned sequence is the audit log bigserial.
grant usage, select on sequence public.news_audit_logs_id_seq to service_role;
