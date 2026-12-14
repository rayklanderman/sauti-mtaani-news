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
