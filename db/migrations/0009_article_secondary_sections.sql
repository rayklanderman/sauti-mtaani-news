begin;

alter table public.news_articles
  add column if not exists secondary_category_ids uuid[] not null default '{}'::uuid[];

create index if not exists news_articles_secondary_categories_idx
  on public.news_articles using gin (secondary_category_ids);

-- Keep the main category and optional section assignments in the same article write.
create or replace function public.news_validate_secondary_categories()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  category_count integer;
begin
  if cardinality(new.secondary_category_ids) = 0 then
    return new;
  end if;

  if array_ndims(new.secondary_category_ids) <> 1
      or new.category_id = any(new.secondary_category_ids) then
    raise exception 'Additional sections must be distinct from the primary section' using errcode = '23514';
  end if;

  -- Lock matching sections so a conflicting category deletion cannot leave a dangling reference.
  select count(*) into category_count
  from (
    select c.id from public.news_categories c
    where c.id = any(new.secondary_category_ids) and c.slug <> 'latest-news'
    order by c.id
    for key share
  ) categories;

  if category_count <> cardinality(new.secondary_category_ids) then
    raise exception 'Additional sections must be valid and unique' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.news_protect_secondary_category()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id = old.id and new.slug <> 'latest-news' then return new; end if;
  end if;
  if exists (
      select 1 from public.news_articles where secondary_category_ids @> array[old.id]
    ) then
    raise exception 'This section is assigned to an article' using errcode = '23503';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.news_validate_secondary_categories() from public, anon, authenticated;
revoke all on function public.news_protect_secondary_category() from public, anon, authenticated;

drop trigger if exists news_validate_secondary_categories on public.news_articles;
create trigger news_validate_secondary_categories
  before insert or update of category_id, secondary_category_ids on public.news_articles
  for each row execute function public.news_validate_secondary_categories();

drop trigger if exists news_protect_secondary_category on public.news_categories;
create trigger news_protect_secondary_category
  before delete or update of id, slug on public.news_categories
  for each row execute function public.news_protect_secondary_category();

notify pgrst, 'reload schema';
commit;