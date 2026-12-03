-- FLOWRITMO fase 2 — Matilha, uivos, comentários, X1, Território (Alfa) e Caçada 100 m.
-- Projeto Supabase do easytime; tudo com prefixo fr_. Pode rodar de novo sem estragar nada.

-- ---------- atleta público (só o que os outros podem ver) ----------
create table if not exists public.fr_athletes (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  username text unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  city text,
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.fr_athletes enable row level security;
drop policy if exists fr_athletes_select on public.fr_athletes;
create policy fr_athletes_select on public.fr_athletes for select to authenticated using (true);
drop policy if exists fr_athletes_insert on public.fr_athletes;
create policy fr_athletes_insert on public.fr_athletes for insert to authenticated with check (id = auth.uid());
drop policy if exists fr_athletes_update on public.fr_athletes;
create policy fr_athletes_update on public.fr_athletes for update to authenticated using (id = auth.uid());

-- ---------- seguir ----------
create table if not exists public.fr_follows (
  follower uuid not null references auth.users(id) on delete cascade default auth.uid(),
  followee uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists fr_follows_followee on public.fr_follows (followee);
alter table public.fr_follows enable row level security;
drop policy if exists fr_follows_select on public.fr_follows;
create policy fr_follows_select on public.fr_follows for select to authenticated using (true);
drop policy if exists fr_follows_insert on public.fr_follows;
create policy fr_follows_insert on public.fr_follows for insert to authenticated with check (follower = auth.uid());
drop policy if exists fr_follows_delete on public.fr_follows;
create policy fr_follows_delete on public.fr_follows for delete to authenticated using (follower = auth.uid());

-- ---------- treinos na nuvem (rota já cortada pela zona de privacidade) ----------
create table if not exists public.fr_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  local_id bigint not null,
  type text not null,
  title text not null default '',
  description text not null default '',
  start_ts bigint not null,
  distance real not null default 0,
  moving_time integer not null default 0,
  elapsed_time integer not null default 0,
  elev_gain real not null default 0,
  avg_hr integer,
  calories integer,
  route jsonb,          -- [[lat,lon],...] simplificado
  splits jsonb,         -- [{km,time,elev}]
  sprint100 real,       -- tempo aproximado da Caçada 100 m (s), se houver trecho plano
  visibility text not null default 'followers' check (visibility in ('public','followers','private')),
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);
create index if not exists fr_activities_user_ts on public.fr_activities (user_id, start_ts desc);
create index if not exists fr_activities_ts on public.fr_activities (start_ts desc);
alter table public.fr_activities enable row level security;

create or replace function public.fr_can_see(owner uuid, vis text)
returns boolean language sql stable security definer set search_path = public as $$
  select owner = auth.uid()
      or vis = 'public'
      or (vis = 'followers' and exists (select 1 from public.fr_follows f where f.follower = auth.uid() and f.followee = owner));
$$;

drop policy if exists fr_activities_select on public.fr_activities;
create policy fr_activities_select on public.fr_activities for select to authenticated using (public.fr_can_see(user_id, visibility));
drop policy if exists fr_activities_insert on public.fr_activities;
create policy fr_activities_insert on public.fr_activities for insert to authenticated with check (user_id = auth.uid());
drop policy if exists fr_activities_update on public.fr_activities;
create policy fr_activities_update on public.fr_activities for update to authenticated using (user_id = auth.uid());
drop policy if exists fr_activities_delete on public.fr_activities;
create policy fr_activities_delete on public.fr_activities for delete to authenticated using (user_id = auth.uid());

-- ---------- uivos (curtidas) ----------
create table if not exists public.fr_kudos (
  activity_id uuid not null references public.fr_activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
alter table public.fr_kudos enable row level security;
drop policy if exists fr_kudos_select on public.fr_kudos;
create policy fr_kudos_select on public.fr_kudos for select to authenticated
  using (exists (select 1 from public.fr_activities a where a.id = activity_id));
drop policy if exists fr_kudos_insert on public.fr_kudos;
create policy fr_kudos_insert on public.fr_kudos for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.fr_activities a where a.id = activity_id));
drop policy if exists fr_kudos_delete on public.fr_kudos;
create policy fr_kudos_delete on public.fr_kudos for delete to authenticated using (user_id = auth.uid());

-- ---------- comentários ----------
create table if not exists public.fr_comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.fr_activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists fr_comments_activity on public.fr_comments (activity_id, created_at);
alter table public.fr_comments enable row level security;
drop policy if exists fr_comments_select on public.fr_comments;
create policy fr_comments_select on public.fr_comments for select to authenticated
  using (exists (select 1 from public.fr_activities a where a.id = activity_id));
drop policy if exists fr_comments_insert on public.fr_comments;
create policy fr_comments_insert on public.fr_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.fr_activities a where a.id = activity_id));
drop policy if exists fr_comments_delete on public.fr_comments;
create policy fr_comments_delete on public.fr_comments for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.fr_activities a where a.id = activity_id and a.user_id = auth.uid()));

-- ---------- Território: trajetos desenhados no mapa ----------
create table if not exists public.fr_segments (
  id uuid primary key default gen_random_uuid(),
  creator uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 2 and 60),
  type text not null default 'run' check (type in ('run','ride','walk')),
  line jsonb not null,   -- [[lat,lon],...]
  length_m real not null check (length_m between 80 and 100000),
  created_at timestamptz not null default now()
);
alter table public.fr_segments enable row level security;
drop policy if exists fr_segments_select on public.fr_segments;
create policy fr_segments_select on public.fr_segments for select to authenticated using (true);
drop policy if exists fr_segments_insert on public.fr_segments;
create policy fr_segments_insert on public.fr_segments for insert to authenticated with check (creator = auth.uid());
drop policy if exists fr_segments_delete on public.fr_segments;
create policy fr_segments_delete on public.fr_segments for delete to authenticated using (creator = auth.uid());

create table if not exists public.fr_segment_efforts (
  id uuid primary key default gen_random_uuid(),
  segment_id uuid not null references public.fr_segments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  activity_id uuid not null references public.fr_activities(id) on delete cascade,
  time_s real not null check (time_s > 0),
  start_ts bigint not null,
  created_at timestamptz not null default now(),
  unique (segment_id, activity_id)
);
create index if not exists fr_segment_efforts_rank on public.fr_segment_efforts (segment_id, time_s);
alter table public.fr_segment_efforts enable row level security;
drop policy if exists fr_segment_efforts_select on public.fr_segment_efforts;
create policy fr_segment_efforts_select on public.fr_segment_efforts for select to authenticated using (true);
drop policy if exists fr_segment_efforts_insert on public.fr_segment_efforts;
create policy fr_segment_efforts_insert on public.fr_segment_efforts for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.fr_activities a where a.id = activity_id and a.user_id = auth.uid()));
drop policy if exists fr_segment_efforts_delete on public.fr_segment_efforts;
create policy fr_segment_efforts_delete on public.fr_segment_efforts for delete to authenticated using (user_id = auth.uid());

-- trava no servidor: velocidade média impossível para o tipo do trajeto = recusado
create or replace function public.fr_check_effort()
returns trigger language plpgsql security definer set search_path = public as $$
declare seg record; act record; speed real; lim real;
begin
  select * into seg from public.fr_segments where id = new.segment_id;
  select * into act from public.fr_activities where id = new.activity_id;
  if act.type not in ('run','walk','hike','ride') then raise exception 'tipo de treino não vale para trajeto'; end if;
  if (seg.type = 'ride') <> (act.type = 'ride') then raise exception 'tipo de treino diferente do trajeto'; end if;
  speed := seg.length_m / new.time_s;
  lim := case seg.type when 'ride' then 22 when 'walk' then 3.5 else 6.7 end; -- m/s: 79 km/h, 12,6 km/h, 24 km/h (~2:29/km)
  if speed > lim then raise exception 'velocidade impossível para %', seg.type; end if;
  return new;
end $$;
drop trigger if exists fr_check_effort on public.fr_segment_efforts;
create trigger fr_check_effort before insert on public.fr_segment_efforts for each row execute function public.fr_check_effort();

-- ---------- X1 ----------
create table if not exists public.fr_challenges (
  id uuid primary key default gen_random_uuid(),
  creator uuid not null references auth.users(id) on delete cascade default auth.uid(),
  opponent uuid not null references auth.users(id) on delete cascade,
  distance_m integer check (distance_m between 100 and 100000),
  segment_id uuid references public.fr_segments(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  message text check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  check (creator <> opponent),
  check (ends_at > starts_at),
  check (distance_m is not null or segment_id is not null)
);
alter table public.fr_challenges enable row level security;
drop policy if exists fr_challenges_select on public.fr_challenges;
create policy fr_challenges_select on public.fr_challenges for select to authenticated using (auth.uid() in (creator, opponent));
drop policy if exists fr_challenges_insert on public.fr_challenges;
create policy fr_challenges_insert on public.fr_challenges for insert to authenticated with check (creator = auth.uid() and status = 'pending');
drop policy if exists fr_challenges_update on public.fr_challenges;
create policy fr_challenges_update on public.fr_challenges for update to authenticated using (auth.uid() in (creator, opponent));

create table if not exists public.fr_challenge_entries (
  challenge_id uuid not null references public.fr_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  activity_id uuid not null references public.fr_activities(id) on delete cascade,
  time_s real not null check (time_s > 0),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
alter table public.fr_challenge_entries enable row level security;
drop policy if exists fr_challenge_entries_select on public.fr_challenge_entries;
create policy fr_challenge_entries_select on public.fr_challenge_entries for select to authenticated
  using (exists (select 1 from public.fr_challenges c where c.id = challenge_id and auth.uid() in (c.creator, c.opponent)));
-- só vale treino gravado no app, dentro do prazo, por quem está no desafio aceito
drop policy if exists fr_challenge_entries_write on public.fr_challenge_entries;
create policy fr_challenge_entries_write on public.fr_challenge_entries for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.fr_challenges c join public.fr_activities a on a.id = activity_id
      where c.id = challenge_id and c.status = 'accepted' and auth.uid() in (c.creator, c.opponent)
        and a.user_id = auth.uid()
        and a.start_ts between (extract(epoch from c.starts_at) * 1000)::bigint and (extract(epoch from c.ends_at) * 1000)::bigint
    )
  );
drop policy if exists fr_challenge_entries_update on public.fr_challenge_entries;
create policy fr_challenge_entries_update on public.fr_challenge_entries for update to authenticated using (user_id = auth.uid());

-- ---------- exclusão de conta: apaga também a parte social ----------
create or replace function public.fr_delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'não autenticado'; end if;
  delete from public.fr_challenges where uid in (creator, opponent);
  delete from public.fr_segments where creator = uid;
  delete from public.fr_activities where user_id = uid;
  delete from public.fr_follows where uid in (follower, followee);
  delete from public.fr_athletes where id = uid;
  delete from public.fr_profiles where id = uid;
  if not exists (select 1 from public.profiles p where p.user_id = uid and (p.box_id is not null or p.is_owner)) then
    delete from auth.users where id = uid;
  end if;
end $$;
revoke all on function public.fr_delete_my_account() from public, anon;
grant execute on function public.fr_delete_my_account() to authenticated;
