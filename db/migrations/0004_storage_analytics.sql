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
  using (bucket_id = 'news-media-private' and public.news_is_staff());

drop policy if exists news_storage_staff_insert on storage.objects;
create policy news_storage_staff_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'news-media-private' and public.news_is_staff());

drop policy if exists news_storage_staff_update on storage.objects;
create policy news_storage_staff_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'news-media-private'
    and (
      public.news_can_edit_all()
      or (public.news_is_staff() and owner = auth.uid())
    )
  )
  with check (
    bucket_id = 'news-media-private'
    and (
      public.news_can_edit_all()
      or (public.news_is_staff() and owner = auth.uid())
    )
  );

drop policy if exists news_storage_editor_delete on storage.objects;
create policy news_storage_editor_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'news-media-private'
    and (public.news_can_edit_all() or (public.news_is_staff() and owner = auth.uid()))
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
