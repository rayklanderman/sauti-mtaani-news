-- News-only additions for editorial dates and atomic publication.
begin;

alter table public.news_articles
  add column if not exists editorial_modified_at timestamptz,
  add column if not exists scheduled_revision integer;
alter table public.news_media add column if not exists serve_private_derivatives boolean not null default false;

-- Carry forward a known approval on the latest legacy revision. A legacy row
-- edited after approval must be reviewed and scheduled again.
with latest as (
  select distinct on (article_id) article_id, revision_no, note, snapshot
  from public.news_article_revisions order by article_id, revision_no desc
)
update public.news_articles a set scheduled_revision = latest.revision_no
from latest where a.id = latest.article_id and a.status = 'scheduled' and a.scheduled_revision is null
  and latest.snapshot->>'status' = 'scheduled'
  and latest.note in ('Scheduled from the newsroom', 'Scheduled by Studio instruction');

create index if not exists news_articles_discovery_order_idx
  on public.news_articles (published_at desc, id desc) where status = 'published';

create or replace function public.news_set_editorial_modified_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.editorial_modified_at := old.editorial_modified_at;
  if new.correction_note is distinct from old.correction_note then
    new.corrected_at := case when new.correction_note is null then null else statement_timestamp() end;
  else
    new.corrected_at := old.corrected_at;
  end if;
  if old.published_at is not null then
    new.published_at := old.published_at;
  end if;
  if old.status = 'published' and new.status = 'published' and
    row(new.headline, new.standfirst, new.editorial_disclosure, new.content_json, new.featured_media_id,
        new.correction_note, new.category_id, new.secondary_category_ids, new.author_id)
    is distinct from
    row(old.headline, old.standfirst, old.editorial_disclosure, old.content_json, old.featured_media_id,
        old.correction_note, old.category_id, old.secondary_category_ids, old.author_id)
  then
    new.editorial_modified_at := statement_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists news_articles_editorial_modified on public.news_articles;
create trigger news_articles_editorial_modified before update on public.news_articles
  for each row execute function public.news_set_editorial_modified_at();

create or replace function public.news_revision_snapshot(p_article public.news_articles, p_tags uuid[])
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'headline', p_article.headline, 'standfirst', p_article.standfirst, 'slug', p_article.slug,
    'status', p_article.status, 'contentJson', p_article.content_json,
    'categoryId', p_article.category_id, 'secondaryCategoryIds', p_article.secondary_category_ids,
    'authorId', p_article.author_id, 'scheduledFor', p_article.scheduled_for, 'tagIds', p_tags,
    'seo', jsonb_build_object('title', p_article.seo_title, 'description', p_article.seo_description,
      'canonicalUrl', p_article.canonical_url, 'noindex', p_article.noindex, 'ogMediaId', p_article.og_media_id)
  );
$$;

-- SECURITY INVOKER preserves article, link, and revision RLS for the caller.
create or replace function public.news_save_article(
  p_id uuid, p_expected_updated_at timestamptz, p_payload jsonb, p_tag_ids uuid[], p_actor uuid
)
returns setof public.news_articles language plpgsql set search_path = '' as $$
declare
  a public.news_articles;
  v public.news_articles;
  revision integer;
  tags uuid[];
  note text;
begin
  if current_user <> 'service_role' and (auth.uid() is null or p_actor is distinct from auth.uid()) then
    raise exception 'Article write requires the acting editor' using errcode = '42501';
  end if;

  v := jsonb_populate_record(null::public.news_articles, p_payload);
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into a from public.news_articles where id = p_id for update;
  if found then
    if current_user <> 'service_role' and a.created_by is distinct from auth.uid() and not public.news_can_edit_all() then
      raise exception 'Article write is not permitted' using errcode = '42501';
    end if;
    select coalesce(max(revision_no), 0) into revision from public.news_article_revisions where article_id = p_id;
    if p_expected_updated_at is null then
      if revision > 0 then
        return next a;
        return;
      end if;
      if a.status not in ('draft', 'review') then
        raise exception 'Only an incomplete draft can be recovered' using errcode = '23514';
      end if;
      -- Older partial Studio rows keep the stored article and any surviving links.
      note := 'Recovered incomplete Studio draft';
      select array(select distinct tag from (
        select unnest(p_tag_ids) as tag union all select tag_id from public.news_article_tags where article_id = p_id
      ) merged order by tag) into tags;
    else
      if a.updated_at is distinct from p_expected_updated_at then
        raise exception 'The article changed. Reload the latest revision before saving.' using errcode = '40001';
      end if;
      update public.news_articles set
        slug = v.slug, headline = v.headline, standfirst = v.standfirst, editorial_disclosure = v.editorial_disclosure,
        category_id = v.category_id, secondary_category_ids = v.secondary_category_ids, author_id = v.author_id,
        featured_media_id = v.featured_media_id, og_media_id = v.og_media_id, content_json = v.content_json,
        content_html = v.content_html, plain_text = v.plain_text, reading_minutes = v.reading_minutes,
        is_featured = v.is_featured, is_editors_pick = v.is_editors_pick, is_breaking = v.is_breaking,
        seo_title = v.seo_title, seo_description = v.seo_description, canonical_url = v.canonical_url, noindex = v.noindex,
        correction_note = v.correction_note, scheduled_for = v.scheduled_for, updated_by = p_actor
      where id = p_id returning * into a;
      note := 'Article updated';
    end if;
  else
    if p_expected_updated_at is not null then
      raise exception 'That article no longer exists' using errcode = 'P0002';
    end if;
    insert into public.news_articles (
      id, slug, headline, standfirst, editorial_disclosure, category_id, secondary_category_ids, author_id, status,
      featured_media_id, og_media_id, content_json, content_html, plain_text, reading_minutes,
      is_featured, is_editors_pick, is_breaking, seo_title, seo_description, canonical_url, noindex, correction_note,
      corrected_at, scheduled_for, published_at, import_source_url, created_by, updated_by
    ) values (
      p_id, v.slug, v.headline, v.standfirst, v.editorial_disclosure, v.category_id, v.secondary_category_ids, v.author_id, v.status,
      v.featured_media_id, v.og_media_id, v.content_json, v.content_html, v.plain_text, v.reading_minutes,
      v.is_featured, v.is_editors_pick, v.is_breaking, v.seo_title, v.seo_description, v.canonical_url, v.noindex, v.correction_note,
      v.corrected_at, v.scheduled_for, v.published_at, v.import_source_url, p_actor, p_actor
    ) returning * into a;
    note := 'Created';
    revision := 0;
  end if;

  tags := coalesce(tags, array(select distinct tag from unnest(p_tag_ids) tag order by tag));
  delete from public.news_article_tags where article_id = p_id;
  insert into public.news_article_tags (article_id, tag_id)
    select p_id, tag from unnest(tags) tag;
  insert into public.news_article_revisions (article_id, revision_no, snapshot, note, created_by)
    values (p_id, revision + 1, public.news_revision_snapshot(a, tags), note, p_actor);
  return next a;
end;
$$;

create or replace function public.news_schedule_article(
  p_id uuid, p_expected_updated_at timestamptz, p_schedule timestamptz, p_actor uuid, p_note text
)
returns setof public.news_articles language plpgsql set search_path = '' as $$
declare
  a public.news_articles;
  revision integer;
  tags uuid[];
begin
  if not public.news_can_edit_all() or p_actor is distinct from auth.uid() then
    raise exception 'Only an editor can schedule articles' using errcode = '42501';
  end if;
  if p_schedule is null or p_schedule <= statement_timestamp() then
    raise exception 'Choose a future publication time in East Africa Time' using errcode = '22007';
  end if;
  select * into a from public.news_articles where id = p_id for update;
  if not found or a.updated_at is distinct from p_expected_updated_at or a.status not in ('draft', 'review', 'scheduled') then
    return;
  end if;
  select coalesce(max(revision_no), 0) + 1 into revision from public.news_article_revisions where article_id = p_id;
  select array(select tag_id from public.news_article_tags where article_id = p_id order by tag_id) into tags;
  update public.news_articles set status = 'scheduled', scheduled_for = p_schedule,
    scheduled_revision = revision, updated_by = p_actor where id = p_id returning * into a;
  insert into public.news_article_revisions (article_id, revision_no, snapshot, note, created_by)
    values (p_id, revision, public.news_revision_snapshot(a, tags), p_note, p_actor);
  return next a;
end;
$$;

-- Only the service role commits scheduled publications. Media, the story,
-- revision, and success audit become visible together after the checked write.
create or replace function public.news_publish_scheduled(
  p_id uuid, p_schedule timestamptz, p_expected_updated_at timestamptz, p_revision integer, p_assets jsonb
)
returns setof public.news_articles language plpgsql set search_path = '' as $$
declare
  a public.news_articles;
  expected_assets text[];
  checked_assets text[];
  checked record;
  media public.news_media;
  tags uuid[];
  revision integer;
begin
  select * into a from public.news_articles where id = p_id for update;
  if not found or a.status <> 'scheduled' or a.scheduled_for is distinct from p_schedule
    or a.scheduled_for > statement_timestamp() or a.updated_at is distinct from p_expected_updated_at
    or a.scheduled_revision is distinct from p_revision or p_revision is null then
    return;
  end if;
  select max(revision_no) into revision from public.news_article_revisions where article_id = p_id;
  if revision is distinct from p_revision then return; end if;

  select array(select distinct id from (
    select a.featured_media_id::text as id union all select a.og_media_id::text union all
    select node->'attrs'->>'mediaId' from jsonb_array_elements(coalesce(a.content_json->'content', '[]')) node
      where node->>'type' = 'figure'
  ) referenced where id is not null and id <> '' order by id) into expected_assets;
  select array(select asset->>'id' from jsonb_array_elements(p_assets) asset order by asset->>'id') into checked_assets;
  if expected_assets is distinct from checked_assets then return; end if;

  for checked in select * from jsonb_to_recordset(p_assets) as items(id uuid, updated_at timestamptz) order by id loop
    select * into media from public.news_media where id = checked.id for update;
    if not found or media.updated_at is distinct from checked.updated_at then return; end if;
  end loop;

  update public.news_media m set is_public = true, serve_private_derivatives = true, published_at = statement_timestamp()
    where m.id::text = any(expected_assets) and not m.is_public;
  update public.news_articles set status = 'published', scheduled_revision = null, scheduled_for = null,
    published_at = coalesce(published_at, statement_timestamp()), updated_by = null
    where id = p_id returning * into a;
  select array(select tag_id from public.news_article_tags where article_id = p_id order by tag_id) into tags;
  insert into public.news_article_revisions (article_id, revision_no, snapshot, note, created_by)
    values (p_id, revision + 1, public.news_revision_snapshot(a, tags), 'Published by the server scheduler', null);
  insert into public.news_audit_logs (actor_email, action, entity_type, entity_id, summary, metadata)
    values ('scheduler', 'article.publish_scheduled', 'article', p_id, 'Scheduled article published', '{}'::jsonb);
  return next a;
end;
$$;

-- A scheduled photo stays in the private bucket. The exact approved derivative
-- becomes readable at publication, while originals and all draft objects keep
-- their existing restrictions.
drop policy if exists news_read_scheduled_public_derivatives on storage.objects;
create policy news_read_scheduled_public_derivatives on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'news-media-private'
    and exists (
      select 1 from public.news_media m
      where m.id::text = split_part(name, '/', 1) and m.is_public and m.serve_private_derivatives
        and name in (
          case when m.variants->'hero'->>'path' = m.id || '/hero.webp' then m.id || '/hero.webp' end,
          case when m.variants->'medium'->>'path' = m.id || '/medium.webp' then m.id || '/medium.webp' end,
          case when m.variants->'thumb'->>'path' = m.id || '/thumb.webp' then m.id || '/thumb.webp' end,
          case when m.variants->'og'->>'path' = m.id || '/og.jpg' then m.id || '/og.jpg' end,
          case when m.variants->'avif'->>'path' = m.id || '/hero.avif' then m.id || '/hero.avif' end
        )
    )
  );

revoke all on function public.news_set_editorial_modified_at() from public, anon, authenticated;
revoke all on function public.news_revision_snapshot(public.news_articles, uuid[]) from public, anon, authenticated;
revoke all on function public.news_save_article(uuid, timestamptz, jsonb, uuid[], uuid) from public, anon, authenticated;
revoke all on function public.news_schedule_article(uuid, timestamptz, timestamptz, uuid, text) from public, anon, authenticated;
revoke all on function public.news_publish_scheduled(uuid, timestamptz, timestamptz, integer, jsonb) from public, anon, authenticated;
grant execute on function public.news_revision_snapshot(public.news_articles, uuid[]) to authenticated, service_role;
grant execute on function public.news_save_article(uuid, timestamptz, jsonb, uuid[], uuid) to authenticated, service_role;
grant execute on function public.news_schedule_article(uuid, timestamptz, timestamptz, uuid, text) to authenticated;
grant execute on function public.news_publish_scheduled(uuid, timestamptz, timestamptz, integer, jsonb) to service_role;

commit;
