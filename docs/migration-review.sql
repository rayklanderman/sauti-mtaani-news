/* ============================================================
   Sauti Mtaani News — APPLIED MIGRATION SET (review record)
   Target: tdslxshxvcmxsbgnrjkk (https://tdslxshxvcmxsbgnrjkk.supabase.co)
   Applied 2026-12-14 via Supabase MCP, in order 0001 -> 0005.
   0006 is prepared but NOT applied; see docs/migration-readiness.md.
   ============================================================ */
-- =============================================================================
-- Sauti Mtaani News — 0001: extensions and enumerated types
-- Dedicated, prefixed identifiers so this schema can coexist safely with the
-- existing Sauti Mtaani civic platform in the same Supabase project.
-- =============================================================================

create extension if not exists "pgcrypto";

do $$
begin
  if not exists (select 1 from pg_type where typname = 'news_article_status') then
    create type public.news_article_status as enum
      ('draft', 'review', 'scheduled', 'published', 'archived');
  end if;

  if not exists (select 1 from pg_type where typname = 'news_editor_role') then
    create type public.news_editor_role as enum ('admin', 'editor', 'contributor');
  end if;

  if not exists (select 1 from pg_type where typname = 'news_subscriber_status') then
    create type public.news_subscriber_status as enum
      ('pending', 'confirmed', 'unsubscribed');
  end if;
end
$$;

-- Shared updated_at trigger. Namespaced to avoid clashing with civic helpers.
create or replace function public.news_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;
-- =============================================================================
-- Sauti Mtaani News — 0002: core editorial tables
-- All identifiers are prefixed with news_ and live in the public schema.
-- Nothing in this migration reads from or writes to existing civic tables.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Editorial staff roles. One row per Supabase auth user with newsroom access.
-- ---------------------------------------------------------------------------
create table if not exists public.news_editor_roles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  role         public.news_editor_role not null default 'contributor',
  display_name text not null,
  is_active    boolean not null default true,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default timezone('utc', now()),
  updated_at   timestamptz not null default timezone('utc', now())
);

comment on table public.news_editor_roles is
  'Newsroom role assignments. The only source of truth for administrative authorization.';

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table if not exists public.news_categories (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique
                    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name            text not null check (char_length(btrim(name)) between 2 and 80),
  description     text check (char_length(description) <= 600),
  seo_title       text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 200),
  position        integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default timezone('utc', now()),
  updated_at      timestamptz not null default timezone('utc', now())
);

create index if not exists news_categories_position_idx
  on public.news_categories (position, name);

-- ---------------------------------------------------------------------------
-- Authors / editorial desks
-- ---------------------------------------------------------------------------
create table if not exists public.news_authors (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique
               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name       text not null check (char_length(btrim(name)) between 2 and 120),
  title      text check (char_length(title) <= 120),
  bio        text check (char_length(bio) <= 1200),
  email      text check (char_length(email) <= 254),
  avatar_url text check (char_length(avatar_url) <= 2048),
  user_id    uuid references auth.users (id) on delete set null,
  is_active  boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists news_authors_name_idx on public.news_authors (name);

-- ---------------------------------------------------------------------------
-- Media library
-- ---------------------------------------------------------------------------
create table if not exists public.news_media (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique check (char_length(storage_path) <= 512),
  mime_type     text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  width         integer not null check (width > 0 and width <= 20000),
  height        integer not null check (height > 0 and height <= 20000),
  bytes         integer not null check (bytes > 0 and bytes <= 26214400),
  alt_text      text not null check (char_length(btrim(alt_text)) between 2 and 500),
  caption       text check (char_length(caption) <= 1200),
  credit        text check (char_length(credit) <= 200),
  credit_url    text check (char_length(credit_url) <= 2048),
  source_url    text check (char_length(source_url) <= 2048),
  rights        text not null default 'unknown'
                  check (rights in ('owned', 'licensed', 'cc-by', 'public-domain', 'third-party', 'unknown')),
  rights_note   text check (char_length(rights_note) <= 1000),
  event_date    date,
  variants      jsonb not null default '{}'::jsonb,
  is_public     boolean not null default false,
  published_at  timestamptz,
  uploaded_by   uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default timezone('utc', now()),
  updated_at    timestamptz not null default timezone('utc', now()),
  constraint news_media_publication_consistency
    check (is_public = false or published_at is not null)
);

create index if not exists news_media_public_idx
  on public.news_media (is_public, published_at desc);
create index if not exists news_media_created_idx
  on public.news_media (created_at desc);

-- ---------------------------------------------------------------------------
-- Media write guard. Contributors may upload into private storage but must not
-- promote media, change ownership or rewrite storage identity. Service-role
-- operations (auth.uid() is null) remain able to publish approved derivatives.
-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- Media identity validation. Every variant path must belong to its own asset,
-- use a recognised derivative filename, and originals may never be disguised
-- as derivatives. Runs for service-role writes too.
-- ---------------------------------------------------------------------------
create or replace function public.news_validate_media_identity(
  p_id uuid,
  p_storage_path text,
  p_variants jsonb
)
returns void
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  derivative jsonb := '{"hero":"hero.webp","medium":"medium.webp","thumb":"thumb.webp","og":"og.jpg","avif":"hero.avif"}'::jsonb;
  entry record;
begin
  if p_storage_path not like p_id::text || '/original.%' then
    raise exception 'Media storage path must be an original file for this asset'
      using errcode = '23514';
  end if;

  for entry in select key, value from jsonb_each(coalesce(p_variants, '{}'::jsonb)) loop
    if not derivative ? entry.key then
      raise exception 'Unknown media derivative key: %', entry.key
        using errcode = '23514';
    end if;
    if (entry.value ->> 'path') is distinct from p_id::text || '/' || (derivative ->> entry.key) then
      raise exception 'Media derivative % does not belong to asset %', entry.key, p_id
        using errcode = '23514';
    end if;
  end loop;
end;
$$;

revoke all on function public.news_validate_media_identity(uuid, text, jsonb) from public;

create or replace function public.news_guard_media_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  actor_role public.news_editor_role := public.news_current_role();
begin
  if tg_op = 'INSERT' then
    perform public.news_validate_media_identity(new.id, new.storage_path, new.variants);
    if actor_role = 'contributor' then
      new.is_public := false;
      new.published_at := null;
      new.uploaded_by := auth.uid();
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and (
    new.storage_path is distinct from old.storage_path
    or new.variants is distinct from old.variants
  ) then
    perform public.news_validate_media_identity(new.id, new.storage_path, new.variants);
  end if;

  if auth.uid() is not null and (
    new.id is distinct from old.id
    or new.storage_path is distinct from old.storage_path
    or new.mime_type is distinct from old.mime_type
    or new.width is distinct from old.width
    or new.height is distinct from old.height
    or new.bytes is distinct from old.bytes
    or new.variants is distinct from old.variants
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Media identity and storage metadata are immutable'
      using errcode = '42501';
  end if;

  if actor_role = 'contributor' and auth.uid() is not null then
    if new.is_public is distinct from old.is_public
      or new.published_at is distinct from old.published_at
      or new.uploaded_by is distinct from old.uploaded_by then
      raise exception 'Contributors cannot change media publication or ownership fields'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.news_guard_media_write() from public;
revoke all on function public.news_validate_media_identity(uuid, text, jsonb) from public;
grant execute on function public.news_guard_media_write() to authenticated, service_role;
grant execute on function public.news_validate_media_identity(uuid, text, jsonb) to authenticated, service_role;

drop trigger if exists news_media_guard on public.news_media;
create trigger news_media_guard
  before insert or update on public.news_media
  for each row execute function public.news_guard_media_write();

-- ---------------------------------------------------------------------------
-- Articles
-- ---------------------------------------------------------------------------
create table if not exists public.news_articles (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique
                      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 120),
  headline          text not null check (char_length(btrim(headline)) between 5 and 220),
  standfirst        text check (char_length(standfirst) <= 1000),
  editorial_disclosure text check (char_length(editorial_disclosure) <= 1000),
  category_id       uuid not null references public.news_categories (id) on delete restrict,
  author_id         uuid references public.news_authors (id) on delete set null,
  status            public.news_article_status not null default 'draft',
  featured_media_id uuid references public.news_media (id) on delete set null,
  og_media_id       uuid references public.news_media (id) on delete set null,
  content_json      jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  content_html      text not null default '',
  plain_text        text not null default '',
  reading_minutes   integer not null default 1 check (reading_minutes between 1 and 120),
  is_featured       boolean not null default false,
  is_editors_pick   boolean not null default false,
  is_breaking       boolean not null default false,
  seo_title         text check (char_length(seo_title) <= 70),
  seo_description   text check (char_length(seo_description) <= 200),
  canonical_url     text check (char_length(canonical_url) <= 2048),
  noindex           boolean not null default false,
  correction_note   text check (char_length(correction_note) <= 1000),
  corrected_at      timestamptz,
  import_source_url text check (char_length(import_source_url) <= 2048),
  view_count        integer not null default 0 check (view_count >= 0),
  published_at      timestamptz,
  scheduled_for     timestamptz,
  created_by        uuid references auth.users (id) on delete set null,
  updated_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default timezone('utc', now()),
  updated_at        timestamptz not null default timezone('utc', now()),
  constraint news_articles_published_requires_date
    check (status <> 'published' or published_at is not null),
  constraint news_articles_scheduled_requires_date
    check (status <> 'scheduled' or scheduled_for is not null),
  constraint news_articles_correction_consistency
    check (correction_note is null or corrected_at is not null)
);

create index if not exists news_articles_public_feed_idx
  on public.news_articles (status, published_at desc)
  where status = 'published';
create index if not exists news_articles_category_idx
  on public.news_articles (category_id, status, published_at desc);
create index if not exists news_articles_author_idx
  on public.news_articles (author_id, status, published_at desc);
create index if not exists news_articles_scheduled_idx
  on public.news_articles (scheduled_for)
  where status = 'scheduled';
create index if not exists news_articles_featured_idx
  on public.news_articles (is_featured, published_at desc)
  where status = 'published' and is_featured;
create index if not exists news_articles_search_idx
  on public.news_articles
  using gin (to_tsvector('english', coalesce(headline, '') || ' ' || coalesce(standfirst, '') || ' ' || coalesce(plain_text, '')));

-- ---------------------------------------------------------------------------
-- Tags and the article/tag join table
-- ---------------------------------------------------------------------------
create table if not exists public.news_tags (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique
               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name       text not null unique check (char_length(btrim(name)) between 2 and 80),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.news_article_tags (
  article_id uuid not null references public.news_articles (id) on delete cascade,
  tag_id     uuid not null references public.news_tags (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (article_id, tag_id)
);

create index if not exists news_article_tags_tag_idx
  on public.news_article_tags (tag_id);

-- ---------------------------------------------------------------------------
-- Revision history — immutable editorial snapshots
-- ---------------------------------------------------------------------------
create table if not exists public.news_article_revisions (
  id          uuid primary key default gen_random_uuid(),
  article_id  uuid not null references public.news_articles (id) on delete cascade,
  revision_no integer not null check (revision_no > 0),
  snapshot    jsonb not null,
  note        text check (char_length(note) <= 500),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default timezone('utc', now()),
  unique (article_id, revision_no)
);

create index if not exists news_article_revisions_article_idx
  on public.news_article_revisions (article_id, revision_no desc);

-- ---------------------------------------------------------------------------
-- Breaking news ticker
-- ---------------------------------------------------------------------------
create table if not exists public.news_breaking_stories (
  id         uuid primary key default gen_random_uuid(),
  text       text not null check (char_length(btrim(text)) between 5 and 240),
  article_id uuid references public.news_articles (id) on delete set null,
  url        text check (char_length(url) <= 2048),
  priority   integer not null default 0,
  is_active  boolean not null default true,
  starts_at  timestamptz not null default timezone('utc', now()),
  ends_at    timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint news_breaking_window check (ends_at is null or ends_at > starts_at)
);

create index if not exists news_breaking_active_idx
  on public.news_breaking_stories (is_active, priority desc, starts_at desc);

-- ---------------------------------------------------------------------------
-- Newsletter subscribers (consent-first, double opt-in)
-- ---------------------------------------------------------------------------
create table if not exists public.news_subscribers (
  id                      uuid primary key default gen_random_uuid(),
  email                   text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  status                  public.news_subscriber_status not null default 'pending',
  consent_version         text not null,
  consent_at              timestamptz not null default timezone('utc', now()),
  confirmed_at            timestamptz,
  unsubscribed_at         timestamptz,
  confirmation_token_hash text,
  unsubscribe_token_hash  text,
  ip_hash                 text check (char_length(ip_hash) <= 128),
  user_agent              text check (char_length(user_agent) <= 500),
  source                  text check (char_length(source) <= 120),
  created_at              timestamptz not null default timezone('utc', now()),
  updated_at              timestamptz not null default timezone('utc', now())
);

create unique index if not exists news_subscribers_email_key
  on public.news_subscribers (lower(email));
create index if not exists news_subscribers_status_idx
  on public.news_subscribers (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Settings (newsroom configuration, public presentation defaults)
-- ---------------------------------------------------------------------------
create table if not exists public.news_settings (
  key        text primary key check (key ~ '^[a-z0-9_.]+$'),
  value      jsonb not null,
  is_public  boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

-- ---------------------------------------------------------------------------
-- Audit log — append only
-- ---------------------------------------------------------------------------
create table if not exists public.news_audit_logs (
  id          bigserial primary key,
  actor_id    uuid,
  actor_email text,
  action      text not null check (char_length(action) <= 80),
  entity_type text not null check (char_length(entity_type) <= 80),
  entity_id   text check (char_length(entity_id) <= 120),
  summary     text check (char_length(summary) <= 500),
  metadata    jsonb not null default '{}'::jsonb,
  ip_hash     text check (char_length(ip_hash) <= 128),
  created_at  timestamptz not null default timezone('utc', now())
);

create index if not exists news_audit_logs_created_idx
  on public.news_audit_logs (created_at desc);
create index if not exists news_audit_logs_entity_idx
  on public.news_audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Daily view aggregates (privacy preserving: no per-visitor rows)
-- ---------------------------------------------------------------------------
create table if not exists public.news_article_daily_views (
  article_id uuid not null references public.news_articles (id) on delete cascade,
  day        date not null,
  views      integer not null default 0 check (views >= 0),
  primary key (article_id, day)
);

create index if not exists news_article_daily_views_day_idx
  on public.news_article_daily_views (day desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists news_categories_updated on public.news_categories;
create trigger news_categories_updated before update on public.news_categories
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_authors_updated on public.news_authors;
create trigger news_authors_updated before update on public.news_authors
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_media_updated on public.news_media;
create trigger news_media_updated before update on public.news_media
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_articles_updated on public.news_articles;
create trigger news_articles_updated before update on public.news_articles
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_breaking_updated on public.news_breaking_stories;
create trigger news_breaking_updated before update on public.news_breaking_stories
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_subscribers_updated on public.news_subscribers;
create trigger news_subscribers_updated before update on public.news_subscribers
  for each row execute function public.news_set_updated_at();

drop trigger if exists news_roles_updated on public.news_editor_roles;
create trigger news_roles_updated before update on public.news_editor_roles
  for each row execute function public.news_set_updated_at();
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
-- =============================================================================
-- Sauti Mtaani News — 0004: storage, view counting, serverless rate limiting
--
-- Security posture:
--   * news-media-private  : staff read; staff upload; owner/editor replace.
--   * news-media-public   : world read; NO authenticated writes. Only the
--                           service-role publication path may place derivatives.
--   * privileged functions: executable by service_role only.
--   * view aggregation     : article id checked, date derived server-side.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('news-media-private', 'news-media-private', false, 26214400,
   array['image/jpeg','image/png','image/webp','image/avif']),
  ('news-media-public', 'news-media-public', true, 26214400,
   array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Private bucket: newsroom staff may read; contributors may only touch their
-- own objects; editors may replace/delete any newsroom object.
drop policy if exists news_storage_staff_read on storage.objects;
create policy news_storage_staff_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'news-media-private'
    and public.news_can_read_private_object(name)
  );

drop policy if exists news_storage_staff_insert on storage.objects;
create policy news_storage_staff_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'news-media-private' and public.news_is_staff());

drop policy if exists news_storage_staff_update on storage.objects;
create policy news_storage_staff_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'news-media-private'
    and public.news_can_read_private_object(name)
  )
  with check (
    bucket_id = 'news-media-private'
    and public.news_can_read_private_object(name)
  );

drop policy if exists news_storage_editor_delete on storage.objects;
create policy news_storage_editor_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'news-media-private'
    and public.news_can_read_private_object(name)
  );

-- Public bucket: readable by everyone; write access is service-role only, so
-- no authenticated policy grants INSERT/UPDATE/DELETE on this bucket.
drop policy if exists news_storage_public_read on storage.objects;
create policy news_storage_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'news-media-public');

-- ---------------------------------------------------------------------------
-- Serverless-compatible rate limiting for the view endpoint. Only the
-- service role may consume buckets.
-- ---------------------------------------------------------------------------
create table if not exists public.news_rate_limits (
  bucket_key   text primary key check (char_length(bucket_key) <= 200),
  window_start timestamptz not null,
  hits         integer not null default 0 check (hits >= 0),
  updated_at   timestamptz not null default timezone('utc', now())
);

alter table public.news_rate_limits enable row level security;

create or replace function public.news_consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_window timestamptz := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );
  current_hits integer;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.news_rate_limits (bucket_key, window_start, hits, updated_at)
  values (p_key, current_window, 1, timezone('utc', now()))
  on conflict (bucket_key) do update
    set hits = case
                 when public.news_rate_limits.window_start = current_window
                   then public.news_rate_limits.hits + 1
                 else 1
               end,
        window_start = current_window,
        updated_at = timezone('utc', now())
  returning hits into current_hits;

  return current_hits <= p_limit;
end;
$$;

revoke all on function public.news_consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.news_consume_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- View counting. The caller supplies only the article id; the aggregate date
-- is derived in UTC. Publication is validated. Service-role only.
-- ---------------------------------------------------------------------------
create or replace function public.news_record_view(p_article_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  view_day date := (timezone('utc', now()))::date;
begin
  if not exists (
    select 1
    from public.news_articles
    where id = p_article_id
      and status = 'published'
      and published_at is not null
      and published_at <= timezone('utc', now())
  ) then
    return;
  end if;

  insert into public.news_article_daily_views (article_id, day, views)
  values (p_article_id, view_day, 1)
  on conflict (article_id, day)
  do update set views = public.news_article_daily_views.views + 1;

  update public.news_articles
     set view_count = view_count + 1
   where id = p_article_id;
end;
$$;

revoke all on function public.news_record_view(uuid) from public, anon, authenticated;
grant execute on function public.news_record_view(uuid) to service_role;

comment on function public.news_record_view(uuid) is
  'Service-role-only view aggregation. Validates publication and derives the day in UTC.';

-- Scheduled publishing is intentionally NOT exposed as a database RPC. It runs
-- through the authenticated server job, which can also publish approved media,
-- write an audit entry and invalidate caches in one transaction of work.
-- =============================================================================
-- Sauti Mtaani News — 0005: explicit least-privilege grants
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
