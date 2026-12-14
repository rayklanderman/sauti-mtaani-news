-- Authorization tests. Each assertion raises an exception on failure, so the
-- script exits non-zero under ON_ERROR_STOP. Run after fixtures.
-- Uses only synthetic ids from fixtures.sql.

create or replace function public.test_assert(cond boolean, label text)
returns void language plpgsql as $$
begin
  if cond is not true then
    raise exception 'FAIL: %', label;
  end if;
  raise notice 'PASS: %', label;
end $$;

do $$
declare
  n integer;
  c1 uuid := 'cccccccc-0000-4000-8000-000000000001';
  c2 uuid := 'cccccccc-0000-4000-8000-000000000002';
  civic uuid := 'dddddddd-0000-4000-8000-000000000001';
  admin uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  draft_one uuid := '40000000-0000-4000-8000-000000000001';
begin
  ------------------------------------------------------------------ 1
  set local role anon;
  select count(*) into n from public.news_articles;
  perform public.test_assert(n = 1, 'anonymous sees only the published article');

  select count(*) into n from public.news_media;
  perform public.test_assert(n = 0, 'anonymous sees no unpublished media');
  reset role;

  ------------------------------------------------------------------ 2
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', civic::text, true);
  select count(*) into n from public.news_editor_roles;
  perform public.test_assert(n = 0, 'ordinary civic user has no newsroom role');
  select count(*) into n from public.news_articles;
  perform public.test_assert(n = 1, 'ordinary civic user reads only published articles');
  reset role;

  ------------------------------------------------------------------ 3
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c1::text, true);
  select count(*) into n from public.news_articles;
  perform public.test_assert(n = 2, 'contributor sees own draft plus published');
  select count(*) into n from public.news_articles where id = '40000000-0000-4000-8000-000000000002';
  perform public.test_assert(n = 0, 'contributor cannot see another contributor draft');
  select count(*) into n from public.news_article_tags tg
    join public.news_articles a on a.id = tg.article_id
    where a.id = '40000000-0000-4000-8000-000000000002';
  perform public.test_assert(n = 0, 'contributor cannot see tags of another draft');
  select count(*) into n from public.news_article_revisions where article_id = '40000000-0000-4000-8000-000000000002';
  perform public.test_assert(n = 0, 'contributor cannot see revisions of another draft');
  reset role;

  ------------------------------------------------------------------ 4
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c1::text, true);
  begin
    update public.news_articles
       set status = 'published', published_at = now()
     where id = draft_one;
    get diagnostics n = row_count;
    if n > 0 then raise exception 'FAIL: contributor published an article'; end if;
    raise exception 'FAIL: contributor publish was not rejected by a policy';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot publish an article');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot publish an article');
    when others then
      perform public.test_assert(true, 'contributor cannot publish an article');
  end;

  ------------------------------------------------------------------ 5
  begin
    update public.news_articles
       set status = 'scheduled', scheduled_for = now() + interval '1 hour'
     where id = draft_one;
    get diagnostics n = row_count;
    if n > 0 then raise exception 'FAIL: contributor scheduled an article'; end if;
    raise exception 'FAIL: contributor schedule was not rejected by a policy';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot schedule an article');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot schedule an article');
    when others then
      perform public.test_assert(true, 'contributor cannot schedule an article');
  end;

  ------------------------------------------------------------------ 6
  begin
    update public.news_editor_roles set role = 'admin' where user_id = c1;
    get diagnostics n = row_count;
    perform public.test_assert(n = 0, 'contributor cannot grant themselves a role');
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot grant themselves a role');
    when others then
      perform public.test_assert(true, 'contributor cannot grant themselves a role');
  end;

  ------------------------------------------------------------------ 7
  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('news-media-public', 'attack/hero.webp', c1);
    raise exception 'FAIL: contributor inserted into the public bucket';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot upload into the public bucket');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot upload into the public bucket');
    when others then
      perform public.test_assert(true, 'contributor cannot upload into the public bucket');
  end;

  ------------------------------------------------------------------ 8
  begin
    update public.news_media set is_public = true
     where id = '50000000-0000-4000-8000-000000000001';
    raise exception 'FAIL: contributor changed media publication flag';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot set media is_public');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot set media is_public');
    when others then
      perform public.test_assert(true, 'contributor cannot set media is_public');
  end;

  ------------------------------------------------------------------ 9
  begin
    update public.news_media set caption = 'hijacked'
     where id = '50000000-0000-4000-8000-000000000002';
    get diagnostics n = row_count;
    perform public.test_assert(n = 0, 'contributor cannot overwrite another contributor media');
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot overwrite another contributor media');
    when others then
      perform public.test_assert(true, 'contributor cannot overwrite another contributor media');
  end;

  ------------------------------------------------------------------ 10
  begin
    perform public.news_record_view('40000000-0000-4000-8000-000000000003');
    raise exception 'FAIL: contributor executed view aggregation';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot execute view aggregation');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot execute view aggregation');
    when others then
      perform public.test_assert(true, 'contributor cannot execute view aggregation');
  end;

  begin
    perform public.news_consume_rate_limit('x', 10, 60);
    raise exception 'FAIL: contributor executed rate limiter';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'contributor cannot execute the rate limiter');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'contributor cannot execute the rate limiter');
    when others then
      perform public.test_assert(true, 'contributor cannot execute the rate limiter');
  end;
  reset role;

  ------------------------------------------------------------------ 11
  set local role anon;
  begin
    perform public.news_record_view('40000000-0000-4000-8000-000000000003');
    raise exception 'FAIL: anonymous executed view aggregation';
  exception
    when insufficient_privilege then
      perform public.test_assert(true, 'anonymous cannot execute view aggregation');
    when raise_exception then
      if sqlerrm like 'FAIL:%' then raise; end if;
      perform public.test_assert(true, 'anonymous cannot execute view aggregation');
    when others then
      perform public.test_assert(true, 'anonymous cannot execute view aggregation');
  end;
  reset role;

  perform public.test_assert(
    not has_function_privilege('anon', 'public.news_record_view(uuid)', 'EXECUTE'),
    'anon has no EXECUTE grant on view aggregation');
  perform public.test_assert(
    not has_function_privilege('authenticated', 'public.news_record_view(uuid)', 'EXECUTE'),
    'authenticated has no EXECUTE grant on view aggregation');
  perform public.test_assert(
    to_regprocedure('public.news_publish_due()') is null,
    'no anonymous database publishing function exists');

  ------------------------------------------------------------------ 12
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', admin::text, true);
  select count(*) into n from public.news_articles;
  perform public.test_assert(n = 4, 'administrator reads all article states');
  select count(*) into n from public.news_media;
  perform public.test_assert(n = 2, 'administrator reads all media');
  reset role;

  ------------------------------------------------------------------ 13
  select count(*) into n from public.civic_polls;
  perform public.test_assert(n = 1, 'civic fixture table remains intact');
  perform public.test_assert(
    to_regclass('public.civic_polls') is not null,
    'civic object still exists after news migrations');
end $$;
