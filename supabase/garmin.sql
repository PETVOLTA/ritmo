-- FLOWRITMO × Garmin Connect (Activity API, push).
-- garmin_links: tokens de cada atleta (só o servidor lê — sem políticas de RLS).
-- garmin_pending: login em andamento (PKCE), apagado no retorno.
-- garmin_activities: treinos que a Garmin empurrou; o app de cada atleta lê os seus e importa.

create table if not exists public.garmin_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  garmin_user_id text not null unique,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  permissions text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.garmin_links enable row level security;

create table if not exists public.garmin_pending (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.garmin_pending enable row level security;

create table if not exists public.garmin_activities (
  summary_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  garmin_user_id text not null,
  activity_type text,
  start_ts bigint,
  data jsonb not null,
  received_at timestamptz not null default now()
);
alter table public.garmin_activities enable row level security;
create index if not exists garmin_activities_user on public.garmin_activities (user_id, received_at desc);

drop policy if exists "garmin: dono lê" on public.garmin_activities;
create policy "garmin: dono lê" on public.garmin_activities for select using (auth.uid() = user_id);
drop policy if exists "garmin: dono apaga" on public.garmin_activities;
create policy "garmin: dono apaga" on public.garmin_activities for delete using (auth.uid() = user_id);

-- o app pergunta se está conectado sem ver os tokens
create or replace function public.garmin_status()
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'connected', exists (select 1 from garmin_links where user_id = auth.uid()),
    'since', (select created_at from garmin_links where user_id = auth.uid())
  );
$$;
revoke all on function public.garmin_status() from public, anon;
grant execute on function public.garmin_status() to authenticated;
