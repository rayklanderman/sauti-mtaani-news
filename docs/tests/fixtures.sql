-- Synthetic fixtures. Deterministic ids only; nothing here is production data.

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'admin@test.invalid'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'editor@test.invalid'),
  ('cccccccc-0000-4000-8000-000000000001', 'contributor1@test.invalid'),
  ('cccccccc-0000-4000-8000-000000000002', 'contributor2@test.invalid'),
  ('dddddddd-0000-4000-8000-000000000001', 'civic-user@test.invalid')
on conflict (id) do nothing;

insert into public.news_editor_roles (user_id, role, display_name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'admin', 'Admin'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'editor', 'Editor'),
  ('cccccccc-0000-4000-8000-000000000001', 'contributor', 'Contributor One'),
  ('cccccccc-0000-4000-8000-000000000002', 'contributor', 'Contributor Two')
on conflict (user_id) do update set role = excluded.role;

insert into public.news_categories (id, slug, name) values
  ('10000000-0000-4000-8000-000000000001', 'governance', 'Governance')
on conflict (id) do nothing;

insert into public.news_authors (id, slug, name) values
  ('20000000-0000-4000-8000-000000000001', 'desk', 'Test Desk')
on conflict (id) do nothing;

insert into public.news_tags (id, slug, name) values
  ('30000000-0000-4000-8000-000000000001', 'test-tag', 'Test Tag')
on conflict (id) do nothing;

insert into public.news_articles
  (id, slug, headline, category_id, author_id, status, content_json, created_by, published_at)
values
  ('40000000-0000-4000-8000-000000000001', 'draft-one', 'Contributor one draft',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   'draft', '{"type":"doc","content":[]}',
   'cccccccc-0000-4000-8000-000000000001', null),
  ('40000000-0000-4000-8000-000000000002', 'draft-two', 'Contributor two draft',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   'draft', '{"type":"doc","content":[]}',
   'cccccccc-0000-4000-8000-000000000002', null),
  ('40000000-0000-4000-8000-000000000003', 'published-story', 'Published story',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   'published', '{"type":"doc","content":[]}',
   'bbbbbbbb-0000-4000-8000-000000000001', now() - interval '1 day'),
  ('40000000-0000-4000-8000-000000000004', 'scheduled-story', 'Scheduled story',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   'draft', '{"type":"doc","content":[]}',
   'bbbbbbbb-0000-4000-8000-000000000001', null)
on conflict (id) do nothing;

update public.news_articles
  set status = 'scheduled', scheduled_for = now() + interval '1 day'
  where id = '40000000-0000-4000-8000-000000000004';

insert into public.news_media
  (id, storage_path, mime_type, width, height, bytes, alt_text, rights, uploaded_by)
values
  ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001/original.jpg',
   'image/webp', 1600, 900, 1000, 'Contributor one image', 'owned',
   'cccccccc-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002/original.jpg',
   'image/webp', 1600, 900, 1000, 'Contributor two image', 'owned',
   'cccccccc-0000-4000-8000-000000000002')
on conflict (id) do nothing;

insert into public.news_article_tags (article_id, tag_id) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001')
on conflict do nothing;

insert into public.news_article_revisions (id, article_id, revision_no, snapshot, created_by)
select gen_random_uuid(), '40000000-0000-4000-8000-000000000001', 1,
       '{"headline":"Contributor one draft"}'::jsonb,
       'cccccccc-0000-4000-8000-000000000001'
on conflict (article_id, revision_no) do nothing;

insert into public.news_settings (key, value) values
  ('site', '{"siteName":"Test"}'::jsonb)
on conflict (key) do nothing;

insert into public.news_breaking_stories (text, created_by) values
  ('Fixture ticker item', 'bbbbbbbb-0000-4000-8000-000000000001');

-- Storage fixtures. owner is null on purpose: service-role uploads must be
-- governed by news_media ownership, not the storage owner column.
insert into storage.objects (id, bucket_id, name, owner) values
  ('60000000-0000-4000-8000-000000000001', 'news-media-private',
   '50000000-0000-4000-8000-000000000001/original.jpg', null),
  ('60000000-0000-4000-8000-000000000002', 'news-media-private',
   '50000000-0000-4000-8000-000000000002/original.jpg', null),
  ('60000000-0000-4000-8000-000000000003', 'news-media-public',
   '50000000-0000-4000-8000-000000000001/original.jpg', null)
on conflict (bucket_id, name) do nothing;


-- Unregistered object owned directly by the editor: exercises the storage-owner
-- fallback, which must stop working when the editorial role is deactivated.
insert into storage.objects (id, bucket_id, name, owner) values
  ('60000000-0000-4000-8000-000000000004', 'news-media-private',
   '99999999-0000-4000-8000-000000000001/unregistered.webp',
   'bbbbbbbb-0000-4000-8000-000000000001')
on conflict (bucket_id, name) do nothing;
