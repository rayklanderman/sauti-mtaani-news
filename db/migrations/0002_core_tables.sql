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
