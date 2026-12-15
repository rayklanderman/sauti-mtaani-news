-- =============================================================================
-- Sauti Mtaani News — 0007: AI Publishing Studio persistence
--
-- Narrowly scoped, forward-only. Touches no civic tables, roles, or existing
-- news objects. Research sessions carry their report as JSONB so follow-up
-- instructions can resume with full context; publication approvals bind to a
-- hash of the exact article revision (see lib/ai/editorial.ts).
-- =============================================================================

create table if not exists public.news_research_sessions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  creator_role text check (creator_role in ('admin', 'editor', 'contributor')),
  instruction text not null check (char_length(instruction) between 10 and 4000),
  options jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in (
    'queued', 'searching', 'retrieving-sources', 'verifying-claims',
    'checking-coverage', 'discovering-photographs', 'preparing-report',
    'awaiting-selection', 'preparing-article', 'awaiting-approval',
    'publishing', 'published', 'failed', 'cancelled')),
  report jsonb,
  article_id uuid references public.news_articles (id) on delete set null,
  approval_hash text check (approval_hash is null or char_length(approval_hash) = 64),
  approved_revision_note text check (approved_revision_note is null or char_length(approved_revision_note) <= 500),
  error text check (error is null or char_length(error) <= 2000),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists news_research_sessions_created_by_idx
  on public.news_research_sessions (created_by, created_at desc);
create index if not exists news_research_sessions_article_idx
  on public.news_research_sessions (article_id);

create table if not exists public.news_ai_usage (
  id uuid primary key default gen_random_uuid(),
  day date not null default (timezone('utc', now()))::date,
  actor_id uuid references auth.users (id) on delete set null,
  searches integer not null default 0 check (searches >= 0),
  sources integer not null default 0 check (sources >= 0),
  images integer not null default 0 check (images >= 0),
  tokens integer not null default 0 check (tokens >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists news_ai_usage_day_idx on public.news_ai_usage (day);

alter table public.news_research_sessions enable row level security;
alter table public.news_ai_usage enable row level security;

revoke all on public.news_research_sessions from anon;
revoke all on public.news_ai_usage from anon;
grant select, insert, update on public.news_research_sessions to authenticated;
revoke delete, truncate, references, trigger on public.news_research_sessions from authenticated;
grant select, insert on public.news_ai_usage to authenticated;
revoke update, delete, truncate, references, trigger on public.news_ai_usage from authenticated;

drop policy if exists news_research_staff_read on public.news_research_sessions;
create policy news_research_staff_read on public.news_research_sessions
  for select to authenticated
  using (public.news_can_edit_all() or created_by = auth.uid());

drop policy if exists news_research_owner_insert on public.news_research_sessions;
create policy news_research_owner_insert on public.news_research_sessions
  for insert to authenticated
  with check (public.news_is_staff() and created_by = auth.uid());

drop policy if exists news_research_owner_update on public.news_research_sessions;
create policy news_research_owner_update on public.news_research_sessions
  for update to authenticated
  using (public.news_can_edit_all() or created_by = auth.uid())
  with check (public.news_can_edit_all() or created_by = auth.uid());

drop policy if exists news_ai_usage_editor_read on public.news_ai_usage;
create policy news_ai_usage_editor_read on public.news_ai_usage
  for select to authenticated
  using (public.news_can_edit_all());

drop policy if exists news_ai_usage_owner_insert on public.news_ai_usage;
create policy news_ai_usage_owner_insert on public.news_ai_usage
  for insert to authenticated
  with check (public.news_is_staff() and actor_id = auth.uid());
