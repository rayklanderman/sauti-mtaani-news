\set ON_ERROR_STOP on
begin;

\set editor 'a50a0100-62e6-4ad7-a780-000000000001'
\set contributor 'a50a0100-62e6-4ad7-a780-000000000002'
\set section 'a50a0100-62e6-4ad7-a780-000000000003'
\set topic 'a50a0100-62e6-4ad7-a780-000000000004'
\set photo 'a50a0100-62e6-4ad7-a780-000000000005'
\set article 'a50a0100-62e6-4ad7-a780-000000000006'
\set missing 'a50a0100-62e6-4ad7-a780-000000000007'
\set partial 'a50a0100-62e6-4ad7-a780-000000000008'

insert into auth.users (id, email) values (:'editor', 'editor@seo.local'), (:'contributor', 'contributor@seo.local');
insert into public.news_editor_roles (user_id, role, display_name) values
 (:'editor', 'editor', 'Fixture editor'), (:'contributor', 'contributor', 'Fixture contributor');
insert into public.news_categories (id, slug, name) values (:'section', 'seo-test-section', 'SEO test section');
insert into public.news_tags (id, slug, name) values (:'topic', 'seo-test-topic', 'SEO test topic');
insert into public.news_media (id, storage_path, mime_type, width, height, bytes, alt_text, rights, variants)
values (:'photo', :'photo' || '/original.jpg', 'image/jpeg', 1200, 630, 100, 'Fixture photo', 'owned',
 jsonb_build_object('hero', jsonb_build_object('path', :'photo' || '/hero.webp'),
                    'og', jsonb_build_object('path', :'photo' || '/og.jpg')));
insert into storage.objects (bucket_id, name) values
 ('news-media-private', :'photo' || '/original.jpg'),
 ('news-media-private', :'photo' || '/hero.webp'),
 ('news-media-private', :'photo' || '/og.jpg'),
 ('news-media-private', :'photo' || '/unlisted.jpg');

create function pg_temp.verify(condition boolean, description text) returns text language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'FAILED: %', description; end if;
  return description;
end;
$$;

select jsonb_build_object(
 'slug', 'seo-db-fixture', 'headline', 'SEO integration fixture', 'standfirst', 'Fixture summary', 'status', 'draft',
 'category_id', :'section', 'secondary_category_ids', '[]'::jsonb, 'featured_media_id', :'photo',
 'content_json', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A verified synthetic story."}]}]}'::jsonb,
 'content_html', '<p>A verified synthetic story.</p>', 'plain_text', 'A verified synthetic story.', 'reading_minutes', 1,
 'is_featured', false, 'is_editors_pick', false, 'is_breaking', false, 'noindex', false
) as payload \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'contributor', true);
select pg_temp.verify(not has_function_privilege(current_user,
 'public.news_publish_scheduled(uuid,timestamptz,timestamptz,integer,jsonb)', 'execute'),
 'Contributors cannot run the scheduled publication transition');
select set_config('request.jwt.claim.sub', :'editor', true);

select id from public.news_save_article(:'article', null, :'payload'::jsonb, array[:'topic'::uuid, :'topic'::uuid], :'editor');
select pg_temp.verify((select count(*) from public.news_article_tags where article_id = :'article') = 1,
 'Case-variant tag IDs can converge safely on a single link');
select pg_temp.verify((select count(*) from public.news_article_revisions where article_id = :'article') = 1,
 'Draft, tag links, and first revision commit together');

select set_config('news.fixture.payload', :'payload', true);
select set_config('news.fixture.missing_id', :'missing', true);
select set_config('news.fixture.editor', :'editor', true);
do $$
begin
  begin
    perform public.news_save_article(current_setting('news.fixture.missing_id')::uuid, null,
      jsonb_set(current_setting('news.fixture.payload')::jsonb, '{slug}', '"invalid-tag-fixture"'),
      array[current_setting('news.fixture.missing_id')::uuid], current_setting('news.fixture.editor')::uuid);
    raise exception 'Invalid tag should abort the save';
  exception when foreign_key_violation then null;
  end;
end;
$$;
select pg_temp.verify(not exists(select 1 from public.news_articles where id = :'missing'), 'A failed tag write rolls back the article');

reset role;
insert into public.news_articles (id, slug, headline, category_id, created_by)
values (:'partial', 'legacy-partial-fixture', 'Preserved legacy draft', :'section', :'editor');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'editor', true);
select id from public.news_save_article(:'partial', null, :'payload'::jsonb, array[:'topic'::uuid], :'editor');
select pg_temp.verify((select headline from public.news_articles where id = :'partial') = 'Preserved legacy draft'
 and (select count(*) from public.news_article_tags where article_id = :'partial') = 1
 and (select count(*) from public.news_article_revisions where article_id = :'partial') = 1,
 'Recover an old partial draft without replacing its stored editorial content');
select id from public.news_save_article(:'partial', null, :'payload'::jsonb, array[:'topic'::uuid], :'editor');
select pg_temp.verify((select count(*) from public.news_article_revisions where article_id = :'partial') = 1,
 'Retrying a recovered Studio draft is idempotent');

select scheduled_for as schedule, updated_at as updated, scheduled_revision as rev
  from public.news_schedule_article(:'article', (select updated_at from public.news_articles where id = :'article'),
    statement_timestamp() + interval '1 hour', :'editor', 'Local fixture approval') \gset first_
reset role;
set local role service_role;
select pg_temp.verify(not exists(select 1 from public.news_publish_scheduled(:'article', :'first_schedule', :'first_updated', :'first_rev', '[]')),
 'Worker cannot publish before the exact due time');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'editor', true);
select scheduled_for as schedule, updated_at as updated, scheduled_revision as rev
  from public.news_schedule_article(:'article', :'first_updated', statement_timestamp() + interval '2 hours',
    :'editor', 'Local fixture reschedule') \gset second_
reset role;
set local role service_role;
select pg_temp.verify(not exists(select 1 from public.news_publish_scheduled(:'article', :'first_schedule', :'first_updated', :'first_rev', '[]')),
 'A stale worker cannot publish a rescheduled article');
reset role;

set local role anon;
select pg_temp.verify(not exists(select 1 from storage.objects where bucket_id = 'news-media-private' and name like :'photo' || '/%'),
 'The draft original and derivatives remain private');
reset role;

-- The fixture advances the clock boundary without a long sleep.
update public.news_articles set scheduled_for = statement_timestamp() where id = :'article'
  returning scheduled_for as schedule, updated_at as updated, scheduled_revision as rev \gset due_
select jsonb_build_array(jsonb_build_object('id', id, 'updated_at', updated_at)) as asset
  from public.news_media where id = :'photo' \gset

set local role service_role;
select pg_temp.verify((select count(*) from public.news_publish_scheduled(:'article', :'due_schedule', :'due_updated', :'due_rev', :'asset')) = 1,
 'The current due revision publishes with its approved image');
select pg_temp.verify(not exists(select 1 from public.news_publish_scheduled(:'article', :'due_schedule', :'due_updated', :'due_rev', :'asset')),
 'The same worker receipt cannot publish a second time');
select pg_temp.verify((select count(*) from public.news_audit_logs where entity_id = :'article' and action = 'article.publish_scheduled') = 1,
 'The successful publication audit is written exactly once');

select published_at as published, coalesce(editorial_modified_at::text, '') as modified
  from public.news_articles where id = :'article' \gset
-- This fixture keeps one transaction open. Apply the same row update as
-- news_record_view without its public-read window based on transaction start.
update public.news_articles set view_count = view_count + 1 where id = :'article';
select pg_temp.verify((select published_at = :'published' and coalesce(editorial_modified_at::text, '') = :'modified'
 and view_count = 1 from public.news_articles where id = :'article'),
 'Page views preserve public publication and modification dates');
reset role;

update public.news_articles set seo_title = 'New metadata only' where id = :'article';
select pg_temp.verify((select editorial_modified_at is null from public.news_articles where id = :'article'),
 'A metadata-only edit preserves the public editorial date');
update public.news_articles set correction_note = 'First recorded correction' where id = :'article'
 returning corrected_at as corrected \gset first_
select pg_sleep(0.01);
update public.news_articles set correction_note = 'Revised correction note' where id = :'article';
select pg_temp.verify((select corrected_at > :'first_corrected' and editorial_modified_at = corrected_at
 and published_at = :'published' from public.news_articles where id = :'article'),
 'A changed correction receives a new editorial date and preserves first publication');

set local role anon;
select pg_temp.verify((select count(*) from storage.objects where bucket_id = 'news-media-private'
 and name like :'photo' || '/%') = 2, 'Only the two exact approved variants become public');
select pg_temp.verify(not exists(select 1 from storage.objects where name in (:'photo' || '/original.jpg', :'photo' || '/unlisted.jpg')),
 'A private original and any unlisted object remain unreadable');
reset role;
update public.news_articles set status = 'archived' where id = :'article';
update public.news_media set is_public = false, published_at = null, serve_private_derivatives = false where id = :'photo';
set local role anon;
select pg_temp.verify(not exists(select 1 from storage.objects where name like :'photo' || '/%'),
 'Withdrawal revokes public access to the derivative paths');
reset role;

rollback;
