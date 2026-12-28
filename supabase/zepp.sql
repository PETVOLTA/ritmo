-- FLOWRITMO × Zepp Open Platform (Amazfit).
-- zepp_links: tokens de cada atleta (só o servidor lê — sem políticas de RLS).
-- zepp_pending: login em andamento, apagado no retorno.
-- zepp_activities: treinos que a Zepp avisou, já lidos do arquivo FIT; o app de cada atleta lê os seus e importa.

create table if not exists public.zepp_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  zepp_user_id text not null unique,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.zepp_links enable row level security;

create table if not exists public.zepp_pending (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.zepp_pending enable row level security;

create table if not exists public.zepp_activities (
  summary_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text,
  start_ts bigint,
  data jsonb not null,
  received_at timestamptz not null default now()
);
alter table public.zepp_activities enable row level security;
create index if not exists zepp_activities_user on public.zepp_activities (user_id, received_at desc);

create policy "zepp: dono lê" on public.zepp_activities for select using (auth.uid() = user_id);

create or replace function public.zepp_status()
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'connected', exists (select 1 from zepp_links where user_id = auth.uid()),
    'since', (select created_at from zepp_links where user_id = auth.uid())
  );
$$;
revoke all on function public.zepp_status() from public, anon;
grant execute on function public.zepp_status() to authenticated;
