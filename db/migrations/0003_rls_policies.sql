-- =============================================================================
-- Sauti Mtaani News — 0003: authorization helpers and Row Level Security
--
-- Model:
--   * anonymous visitors: published articles, active categories, public media,
--     public settings and the breaking ticker window only.
--   * contributors: draft/review access to their own work plus their uploads.
--   * editors: full editorial access, cannot manage roles or site settings.
--   * admins: everything, including roles and settings.
-- Authorization is evaluated in the database, not in the browser.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER so policy evaluation can read the roles table
-- without recursing through its own RLS policies.
-- ---------------------------------------------------------------------------
create or replace function public.news_current_role()
returns public.news_editor_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.role
  from public.news_editor_roles r
  where r.user_id = auth.uid()
    and r.is_active = true
  limit 1;
$$;

create or replace function public.news_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.news_current_role() is not null;
$$;

create or replace function public.news_can_edit_all()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.news_current_role() in ('admin', 'editor');
$$;

create or replace function public.news_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.news_current_role() = 'admin';
$$;

revoke all on function public.news_current_role() from public;
revoke all on function public.news_is_staff() from public;
revoke all on function public.news_can_edit_all() from public;
revoke all on function public.news_is_admin() from public;
grant execute on function public.news_current_role() to anon, authenticated;
grant execute on function public.news_is_staff() to anon, authenticated;
grant execute on function public.news_can_edit_all() to anon, authenticated;
grant execute on function public.news_is_admin() to anon, authenticated;

-- Private media access is decided by the application ownership model in
-- news_media first, with the storage owner as a fallback for objects that were
-- uploaded but not yet registered. Both branches require an active newsroom
-- role, so a deactivated account cannot keep reading objects it used to own.
create or replace function public.news_can_read_private_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.news_media m
    where m.id::text = split_part(p_name, '/', 1)
      and (m.uploaded_by = auth.uid() or public.news_can_edit_all())
  )
  or (
    public.news_is_staff()
    and exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'news-media-private'
        and o.name = p_name
        and o.owner = auth.uid()
    )
  );
$$;

revoke all on function public.news_can_read_private_object(text) from public, anon;
grant execute on function public.news_can_read_private_object(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------
alter table public.news_editor_roles      enable row level security;
alter table public.news_categories        enable row level security;
alter table public.news_authors           enable row level security;
alter table public.news_media             enable row level security;
alter table public.news_articles          enable row level security;
alter table public.news_tags              enable row level security;
alter table public.news_article_tags      enable row level security;
alter table public.news_article_revisions enable row level security;
alter table public.news_breaking_stories  enable row level security;
alter table public.news_subscribers       enable row level security;
alter table public.news_settings          enable row level security;
alter table public.news_audit_logs        enable row level security;
alter table public.news_article_daily_views enable row level security;

-- ---------------------------------------------------------------------------
-- news_editor_roles
-- ---------------------------------------------------------------------------
drop policy if exists news_roles_read_self on public.news_editor_roles;
create policy news_roles_read_self on public.news_editor_roles
  for select to authenticated
  using (user_id = auth.uid() or public.news_is_admin());

drop policy if exists news_roles_admin_write on public.news_editor_roles;
create policy news_roles_admin_write on public.news_editor_roles
  for all to authenticated
  using (public.news_is_admin())
  with check (public.news_is_admin());

-- ---------------------------------------------------------------------------
-- news_categories
-- ---------------------------------------------------------------------------
drop policy if exists news_categories_public_read on public.news_categories;
create policy news_categories_public_read on public.news_categories
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists news_categories_staff_read on public.news_categories;
create policy news_categories_staff_read on public.news_categories
  for select to authenticated
  using (public.news_is_staff());

drop policy if exists news_categories_editor_write on public.news_categories;
create policy news_categories_editor_write on public.news_categories
  for all to authenticated
  using (public.news_can_edit_all())
  with check (public.news_can_edit_all());

-- ---------------------------------------------------------------------------
-- news_authors
-- ---------------------------------------------------------------------------
drop policy if exists news_authors_public_read on public.news_authors;
create policy news_authors_public_read on public.news_authors
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists news_authors_staff_read on public.news_authors;
create policy news_authors_staff_read on public.news_authors
  for select to authenticated
  using (public.news_is_staff());

drop policy if exists news_authors_editor_write on public.news_authors;
create policy news_authors_editor_write on public.news_authors
  for all to authenticated
  using (public.news_can_edit_all())
  with check (public.news_can_edit_all());

-- ---------------------------------------------------------------------------
-- news_media
-- ---------------------------------------------------------------------------
drop policy if exists news_media_public_read on public.news_media;
create policy news_media_public_read on public.news_media
  for select to anon, authenticated
  using (is_public = true);

drop policy if exists news_media_staff_read on public.news_media;
create policy news_media_staff_read on public.news_media
  for select to authenticated
  using (
    public.news_can_edit_all()
    or is_public = true
    or (public.news_is_staff() and uploaded_by = auth.uid())
  );

drop policy if exists news_media_staff_insert on public.news_media;
create policy news_media_staff_insert on public.news_media
  for insert to authenticated
  with check (public.news_is_staff() and uploaded_by = auth.uid());

drop policy if exists news_media_owner_update on public.news_media;
create policy news_media_owner_update on public.news_media
  for update to authenticated
  using (public.news_can_edit_all() or (public.news_is_staff() and uploaded_by = auth.uid()))
  with check (public.news_can_edit_all() or (public.news_is_staff() and uploaded_by = auth.uid()));

drop policy if exists news_media_editor_delete on public.news_media;
create policy news_media_editor_delete on public.news_media
  for delete to authenticated
  using (public.news_can_edit_all());

-- ---------------------------------------------------------------------------
-- news_articles
-- ---------------------------------------------------------------------------
drop policy if exists news_articles_public_read on public.news_articles;
create policy news_articles_public_read on public.news_articles
  for select to anon, authenticated
  using (
    status = 'published'
    and published_at is not null
    and published_at <= timezone('utc', now())
  );

drop policy if exists news_articles_staff_read on public.news_articles;
create policy news_articles_staff_read on public.news_articles
  for select to authenticated
  using (
    public.news_can_edit_all()
    or (public.news_is_staff() and created_by = auth.uid())
  );

drop policy if exists news_articles_staff_insert on public.news_articles;
create policy news_articles_staff_insert on public.news_articles
  for insert to authenticated
  with check (
    public.news_is_staff()
    and created_by = auth.uid()
    and (public.news_can_edit_all() or status in ('draft', 'review'))
  );

drop policy if exists news_articles_update on public.news_articles;
create policy news_articles_update on public.news_articles
  for update to authenticated
  using (
    public.news_can_edit_all()
    or (public.news_is_staff() and created_by = auth.uid() and status in ('draft', 'review'))
  )
  with check (
    public.news_can_edit_all()
    or (public.news_is_staff() and created_by = auth.uid() and status in ('draft', 'review'))
  );

drop policy if exists news_articles_admin_delete on public.news_articles;
create policy news_articles_admin_delete on public.news_articles
  for delete to authenticated
  using (public.news_is_admin());

-- ---------------------------------------------------------------------------
-- news_tags / news_article_tags
-- ---------------------------------------------------------------------------
drop policy if exists news_tags_public_read on public.news_tags;
create policy news_tags_public_read on public.news_tags
  for select to anon, authenticated
  using (true);

drop policy if exists news_tags_editor_write on public.news_tags;
create policy news_tags_editor_write on public.news_tags
  for all to authenticated
  using (public.news_can_edit_all())
  with check (public.news_can_edit_all());

drop policy if exists news_article_tags_public_read on public.news_article_tags;
create policy news_article_tags_public_read on public.news_article_tags
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.news_articles a
      where a.id = article_id
        and a.status = 'published'
        and a.published_at is not null
        and a.published_at <= timezone('utc', now())
    )
  );

drop policy if exists news_article_tags_staff_read on public.news_article_tags;
create policy news_article_tags_staff_read on public.news_article_tags
  for select to authenticated
  using (
    public.news_can_edit_all()
    or exists (
      select 1 from public.news_articles a
      where a.id = article_id and a.created_by = auth.uid()
    )
  );

drop policy if exists news_article_tags_staff_insert on public.news_article_tags;
create policy news_article_tags_staff_insert on public.news_article_tags
  for insert to authenticated
  with check (
    public.news_can_edit_all()
    or exists (
      select 1 from public.news_articles a
      where a.id = article_id and a.created_by = auth.uid()
    )
  );

drop policy if exists news_article_tags_staff_delete on public.news_article_tags;
create policy news_article_tags_staff_delete on public.news_article_tags
  for delete to authenticated
  using (
    public.news_can_edit_all()
    or exists (
      select 1 from public.news_articles a
      where a.id = article_id and a.created_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- news_article_revisions — append only
-- ---------------------------------------------------------------------------
drop policy if exists news_revisions_read on public.news_article_revisions;
create policy news_revisions_read on public.news_article_revisions
  for select to authenticated
  using (
    public.news_can_edit_all()
    or exists (
      select 1 from public.news_articles a
      where a.id = article_id and a.created_by = auth.uid()
    )
  );

drop policy if exists news_revisions_insert on public.news_article_revisions;
create policy news_revisions_insert on public.news_article_revisions
  for insert to authenticated
  with check (
    public.news_can_edit_all()
    or exists (
      select 1 from public.news_articles a
      where a.id = article_id and a.created_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- news_breaking_stories
-- ---------------------------------------------------------------------------
drop policy if exists news_breaking_public_read on public.news_breaking_stories;
create policy news_breaking_public_read on public.news_breaking_stories
  for select to anon, authenticated
  using (
    is_active = true
    and starts_at <= timezone('utc', now())
    and (ends_at is null or ends_at > timezone('utc', now()))
  );

drop policy if exists news_breaking_staff_read on public.news_breaking_stories;
create policy news_breaking_staff_read on public.news_breaking_stories
  for select to authenticated
  using (public.news_can_edit_all());

drop policy if exists news_breaking_editor_write on public.news_breaking_stories;
create policy news_breaking_editor_write on public.news_breaking_stories
  for all to authenticated
  using (public.news_can_edit_all())
  with check (public.news_can_edit_all());

-- ---------------------------------------------------------------------------
-- news_subscribers — newsletter operations go through server routes using the
-- service role; no client-facing access to subscriber data at all.
-- ---------------------------------------------------------------------------
drop policy if exists news_subscribers_editor_read on public.news_subscribers;
create policy news_subscribers_editor_read on public.news_subscribers
  for select to authenticated
  using (public.news_can_edit_all());

drop policy if exists news_subscribers_editor_update on public.news_subscribers;
create policy news_subscribers_editor_update on public.news_subscribers
  for update to authenticated
  using (public.news_can_edit_all())
  with check (public.news_can_edit_all());

drop policy if exists news_subscribers_admin_delete on public.news_subscribers;
create policy news_subscribers_admin_delete on public.news_subscribers
  for delete to authenticated
  using (public.news_is_admin());

-- ---------------------------------------------------------------------------
-- news_settings
-- ---------------------------------------------------------------------------
drop policy if exists news_settings_public_read on public.news_settings;
create policy news_settings_public_read on public.news_settings
  for select to anon, authenticated
  using (is_public = true);

drop policy if exists news_settings_staff_read on public.news_settings;
create policy news_settings_staff_read on public.news_settings
  for select to authenticated
  using (public.news_is_staff());

drop policy if exists news_settings_admin_write on public.news_settings;
create policy news_settings_admin_write on public.news_settings
  for all to authenticated
  using (public.news_is_admin())
  with check (public.news_is_admin());

-- ---------------------------------------------------------------------------
-- news_audit_logs — readable by editors, writable only by the server
-- ---------------------------------------------------------------------------
drop policy if exists news_audit_editor_read on public.news_audit_logs;
create policy news_audit_editor_read on public.news_audit_logs
  for select to authenticated
  using (public.news_can_edit_all());

-- ---------------------------------------------------------------------------
-- news_article_daily_views
-- ---------------------------------------------------------------------------
drop policy if exists news_views_editor_read on public.news_article_daily_views;
create policy news_views_editor_read on public.news_article_daily_views
  for select to authenticated
  using (public.news_can_edit_all());
