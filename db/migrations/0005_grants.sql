-- =============================================================================
-- [PERSON_NAME] News — 0005: explicit grants
-- [PERSON_NAME] normally provisions table grants automatically; stating them keeps
-- local, preview and production behaviour identical. RLS still decides rows.
-- Anonymous access is read-only and narrow.
-- =============================================================================

grant usage on schema public to anon, authenticated;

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
grant select, insert on public.news_audit_logs to authenticated;
grant select on public.news_article_daily_views to authenticated;
grant select, insert, update, delete on public.news_editor_roles to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
