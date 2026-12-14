-- Isolated Postgres bootstrap that mimics the parts of Supabase the news
-- schema depends on: roles, auth.uid(), and the storage tables.
-- Run only against a disposable database. Never against production.

create extension if not exists pgcrypto;

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

create schema if not exists auth;
create schema if not exists storage;

create table if not exists auth.users (
  id uuid primary key,
  email text unique not null
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ),
    ''
  )::uuid;
$$;

grant usage on schema auth to anon, authenticated, service_role;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets (id),
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);

alter table storage.objects enable row level security;

grant usage on schema storage to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.objects to anon;
grant all on storage.objects to service_role;

-- A civic object that must survive the news migrations and rollback.
create table if not exists public.civic_polls (
  id uuid primary key default gen_random_uuid(),
  title text not null
);
insert into public.civic_polls (title) values ('Civic fixture poll');

-- Deliberately restricted civic object: proves news migrations do not widen it.
create table if not exists public.civic_secret (
  id integer primary key,
  secret text not null
);
revoke all on public.civic_secret from public, anon, authenticated;
grant select on public.civic_secret to service_role;
insert into public.civic_secret (id, secret) values (1, 'civic-only')
on conflict (id) do nothing;

-- Pre-migration ACL snapshot for every civic/public relation and the schema.
create table if not exists public.civic_acl_snapshot as
select c.relname as object_name, coalesce(c.relacl::text, '') as acl
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p');

create table if not exists public.civic_schema_acl_snapshot as
select coalesce(n.nspacl::text, '') as acl
from pg_namespace n
where n.nspname = 'public';
