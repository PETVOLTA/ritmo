-- FLOWRITMO × Polar AccessLink.
-- polar_links: token de cada atleta (só o servidor lê — sem políticas de RLS).
-- polar_pending: login em andamento, apagado no retorno.
-- polar_config: chave de assinatura do webhook (só o servidor).
-- polar_activities: treinos que a Polar avisou; o app de cada atleta lê os seus e importa.

create table if not exists public.polar_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  polar_user_id text not null unique,
  access_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.polar_links enable row level security;

create table if not exists public.polar_pending (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.polar_pending enable row level security;

create table if not exists public.polar_config (
  id int primary key,
  webhook_id text,
  signature_secret_key text,
  created_at timestamptz not null default now()
);
alter table public.polar_config enable row level security;

create table if not exists public.polar_activities (
  exercise_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  polar_user_id text not null,
  sport text,
  start_time text,
  data jsonb not null,
  received_at timestamptz not null default now()
);
alter table public.polar_activities enable row level security;
create index if not exists polar_activities_user on public.polar_activities (user_id, received_at desc);

drop policy if exists "polar: dono lê" on public.polar_activities;
create policy "polar: dono lê" on public.polar_activities for select using (auth.uid() = user_id);
drop policy if exists "polar: dono apaga" on public.polar_activities;
create policy "polar: dono apaga" on public.polar_activities for delete using (auth.uid() = user_id);

create or replace function public.polar_status()
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'connected', exists (select 1 from polar_links where user_id = auth.uid()),
    'since', (select created_at from polar_links where user_id = auth.uid())
  );
$$;
revoke all on function public.polar_status() from public, anon;
grant execute on function public.polar_status() to authenticated;
