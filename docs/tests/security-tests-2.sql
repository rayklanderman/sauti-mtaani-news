-- Round 2: civic ACL isolation, private storage ownership, adversarial media.
do $$
declare
  n integer;
  c1 uuid := 'cccccccc-0000-4000-8000-000000000001';
  c2 uuid := 'cccccccc-0000-4000-8000-000000000002';
  editor uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
  civic uuid := 'dddddddd-0000-4000-8000-000000000001';
begin
  ------------------------------------------------------------------ civic ACLs
  select count(*) into n
  from public.civic_acl_snapshot s
  join pg_class c on c.relname = s.object_name
  join pg_namespace ns on ns.oid = c.relnamespace and ns.nspname = 'public'
  where coalesce(c.relacl::text, '') is distinct from s.acl;
  perform public.test_assert(n = 0, 'civic relation ACLs unchanged by news migrations');

  select count(*) into n
  from public.civic_schema_acl_snapshot s
  join pg_namespace ns on ns.nspname = 'public'
  where coalesce(ns.nspacl::text, '') is distinct from s.acl;
  perform public.test_assert(n = 0, 'public schema ACL unchanged by news migrations');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', civic::text, true);
  perform public.test_assert(
    not has_table_privilege(current_user, 'public.civic_secret', 'SELECT'),
    'ordinary authenticated user has no civic_secret privilege');
  select count(*) into n from storage.objects where bucket_id = 'news-media-private';
  perform public.test_assert(n = 0, 'civic user cannot read private news media');
  reset role;

  ------------------------------------------------------------------ storage ownership
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c1::text, true);
  select count(*) into n from storage.objects
   where bucket_id = 'news-media-private'
     and name like '50000000-0000-4000-8000-000000000001/%';
  perform public.test_assert(n = 1, 'contributor one reads own private object');
  select count(*) into n from storage.objects
   where bucket_id = 'news-media-private'
     and name like '50000000-0000-4000-8000-000000000002/%';
  perform public.test_assert(n = 0, 'contributor one cannot read contributor two object');
  reset role;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor::text, true);
  select count(*) into n from storage.objects where bucket_id = 'news-media-private';
  perform public.test_assert(n = 3, 'editor reads all private news objects');
  reset role;

  set local role anon;
  select count(*) into n from storage.objects where bucket_id = 'news-media-public';
  perform public.test_assert(n = 1, 'anonymous can read published public-bucket object');
  reset role;

  ------------------------------------------------------------------ adversarial media
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c1::text, true);

  begin
    insert into public.news_media
      (id, storage_path, mime_type, width, height, bytes, alt_text, rights, uploaded_by)
    values
      ('70000000-0000-4000-8000-000000000001',
       '50000000-0000-4000-8000-000000000002/original.jpg',
       'image/jpeg', 800, 600, 100, 'Cross-asset attempt', 'owned', c1);
    raise exception 'FAIL: cross-asset storage path accepted';
  exception
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'cross-asset storage path rejected');
    when others then
      perform public.test_assert(true, 'cross-asset storage path rejected');
  end;

  begin
    insert into public.news_media
      (id, storage_path, mime_type, width, height, bytes, alt_text, rights, uploaded_by, variants)
    values
      ('70000000-0000-4000-8000-000000000002',
       '70000000-0000-4000-8000-000000000002/original.jpg',
       'image/jpeg', 800, 600, 100, 'Original disguise', 'owned', c1,
       '{"original":{"path":"70000000-0000-4000-8000-000000000002/original.jpg"}}'::jsonb);
    raise exception 'FAIL: original disguised as derivative accepted';
  exception
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'original disguised as derivative rejected');
    when others then
      perform public.test_assert(true, 'original disguised as derivative rejected');
  end;

  begin
    update public.news_media
       set variants = '{"hero":{"path":"50000000-0000-4000-8000-000000000002/hero.webp"}}'::jsonb
     where id = '50000000-0000-4000-8000-000000000001';
    raise exception 'FAIL: cross-asset variant update accepted';
  exception
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'cross-asset variant update rejected');
    when others then
      perform public.test_assert(true, 'cross-asset variant update rejected');
  end;

  ------------------------------------------------------------------ legitimate creation
  begin
    insert into public.news_media
      (id, storage_path, mime_type, width, height, bytes, alt_text, rights, uploaded_by)
    values
      ('70000000-0000-4000-8000-000000000010',
       '70000000-0000-4000-8000-000000000010/original.jpg',
       'image/jpeg', 800, 600, 100, 'Legitimate upload', 'owned', c1);
    perform public.test_assert(true, 'legitimate contributor media creation succeeds');
  exception
    when others then
      perform public.test_assert(false, 'legitimate contributor media creation succeeds: ' || sqlerrm);
  end;

  reset role;

  ------------------------------------------------------------------ deactivation
  update public.news_editor_roles set is_active = false where user_id = editor;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor::text, true);
  select count(*) into n from storage.objects where bucket_id = 'news-media-private';
  perform public.test_assert(n = 0, 'deactivated editor reads no private media through owner fallback');
  reset role;

  update public.news_editor_roles set is_active = true where user_id = editor;
end $$;
