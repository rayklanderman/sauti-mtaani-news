-- =============================================================================
-- Sauti Mtaani News — 0004: storage bucket, view counting, scheduled publication
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Dedicated, private media bucket for drafts, originals and unpublished
-- derivatives. A separate public bucket receives only approved derivatives.
-- Published articles are streamed through /media/<path>; drafts and originals
-- are never world-readable.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('news-media-private', 'news-media-private', false, 26214400, array['image/jpeg','image/png','image/webp','image/avif']),
  ('news-media-public', 'news-media-public', true, 26214400, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists news_storage_staff_read on storage.objects;
create policy news_storage_staff_read on storage.objects
  for select to authenticated
  using (bucket_id = 'news-media-private' and public.news_is_staff());

drop policy if exists news_storage_staff_insert on storage.objects;
create policy news_storage_staff_insert on storage.objects
  for insert to authenticated
  with check (bucket_id in ('news-media-private','news-media-public') and public.news_is_staff());

drop policy if exists news_storage_staff_update on storage.objects;
create policy news_storage_staff_update on storage.objects
  for update to authenticated
  using (bucket_id in ('news-media-private','news-media-public') and public.news_is_staff())
  with check (bucket_id in ('news-media-private','news-media-public') and public.news_is_staff());

drop policy if exists news_storage_editor_delete on storage.objects;
create policy news_storage_editor_delete on storage.objects
  for delete to authenticated
  using (bucket_id in ('news-media-private','news-media-public') and public.news_can_edit_all());

drop policy if exists news_storage_public_read on storage.objects;
create policy news_storage_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'news-media-public');

-- ---------------------------------------------------------------------------
-- Privacy-preserving view counting. Raw visitor identifiers are never stored;
-- the route hashes the address with a rotating salt and the table keeps daily
-- aggregates only.
-- ---------------------------------------------------------------------------
create or replace function public.news_record_view(p_article_id uuid, p_day date default current_date)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.news_articles
    where id = p_article_id
      and status = 'published'
      and published_at is not null
      and published_at <= timezone('utc', now())
  ) then
    return;
  end if;

  insert into public.news_article_daily_views (article_id, day, views)
  values (p_article_id, p_day, 1)
  on conflict (article_id, day)
  do update set views = public.news_article_daily_views.views + 1;

  update public.news_articles
     set view_count = view_count + 1
   where id = p_article_id;
end;
$$;

revoke all on function public.news_record_view(uuid, date) from public;
grant execute on function public.news_record_view(uuid, date) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled publication. Called opportunistically by the reader path and by
-- the authenticated cron route. Runs as definer so it can flip due drafts
-- without granting anyone UPDATE rights on articles.
-- ---------------------------------------------------------------------------
create or replace function public.news_publish_due()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  affected integer;
begin
  update public.news_articles
     set status = 'published',
         published_at = coalesce(scheduled_for, timezone('utc', now()))
   where status = 'scheduled'
     and scheduled_for is not null
     and scheduled_for <= timezone('utc', now());

  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public.news_publish_due() from public;
grant execute on function public.news_publish_due() to anon, authenticated;

comment on function public.news_publish_due() is
  'Publishes scheduled articles whose time has arrived. Safe to call repeatedly.';
