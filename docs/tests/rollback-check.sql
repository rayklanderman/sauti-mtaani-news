-- Run after rollback-news.sql. Verifies the rollback removed only news objects
-- and left a civic fixture untouched.
do $$
declare n integer;
begin
  select count(*) into n from public.civic_polls;
  if n <> 1 then
    raise exception 'FAIL: civic fixture rows changed (%).', n;
  end if;
  raise notice 'PASS: civic fixture rows survive rollback';

  if to_regclass('public.news_articles') is not null then
    raise exception 'FAIL: news_articles still exists after rollback';
  end if;
  raise notice 'PASS: news_articles removed';

  if to_regclass('public.news_article_daily_views') is not null then
    raise exception 'FAIL: daily views table still exists';
  end if;
  raise notice 'PASS: daily views removed';

  if to_regprocedure('public.news_record_view(uuid)') is not null then
    raise exception 'FAIL: view function still exists';
  end if;
  raise notice 'PASS: privileged functions removed';

  if exists (select 1 from pg_policies where policyname like 'news\_%' escape '\') then
    raise exception 'FAIL: news policies still exist';
  end if;
  raise notice 'PASS: news policies removed';

  if exists (select 1 from storage.buckets where id like 'news-media-%') then
    raise exception 'FAIL: news buckets still exist';
  end if;
  raise notice 'PASS: news buckets removed';
end $$;
