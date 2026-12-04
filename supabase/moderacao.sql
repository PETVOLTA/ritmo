-- FLOWRITMO — denunciar e bloquear (exigência da Apple para conteúdo criado por usuários).
-- Pode rodar de novo sem estragar nada.

create table if not exists public.fr_blocks (
  blocker uuid not null references auth.users(id) on delete cascade default auth.uid(),
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.fr_blocks enable row level security;
drop policy if exists fr_blocks_select on public.fr_blocks;
create policy fr_blocks_select on public.fr_blocks for select to authenticated using (blocker = auth.uid());
drop policy if exists fr_blocks_delete on public.fr_blocks;
create policy fr_blocks_delete on public.fr_blocks for delete to authenticated using (blocker = auth.uid());

create table if not exists public.fr_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references auth.users(id) on delete cascade default auth.uid(),
  target_type text not null check (target_type in ('activity','comment','athlete')),
  target_id uuid not null,
  target_user uuid references auth.users(id) on delete set null,
  reason text not null default 'outro',
  created_at timestamptz not null default now(),
  status text not null default 'novo' check (status in ('novo','analisado'))
);
alter table public.fr_reports enable row level security;
drop policy if exists fr_reports_select on public.fr_reports;
create policy fr_reports_select on public.fr_reports for select to authenticated using (reporter = auth.uid());
drop policy if exists fr_reports_insert on public.fr_reports;
create policy fr_reports_insert on public.fr_reports for insert to authenticated with check (reporter = auth.uid());

-- bloquear: some o conteúdo da pessoa e desfaz o "seguir" dos dois lados
create or replace function public.fr_block(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  if p_user = auth.uid() then return; end if;
  insert into fr_blocks(blocker, blocked) values (auth.uid(), p_user) on conflict do nothing;
  delete from fr_follows where (follower = auth.uid() and followee = p_user) or (follower = p_user and followee = auth.uid());
end $$;
revoke all on function public.fr_block(uuid) from public, anon;
grant execute on function public.fr_block(uuid) to authenticated;

-- quem me bloqueou não aparece para mim e eu não apareço para ele no feed
create or replace function public.fr_blocked_either(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from fr_blocks where (blocker = auth.uid() and blocked = p_user) or (blocker = p_user and blocked = auth.uid()))
$$;
grant execute on function public.fr_blocked_either(uuid) to authenticated;

-- excluir conta apaga tudo da pessoa (inclusive bloqueios, denúncias, uivos e comentários)
create or replace function public.fr_delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'não autenticado'; end if;
  delete from public.fr_comments where user_id = uid;
  delete from public.fr_kudos where user_id = uid;
  delete from public.fr_blocks where uid in (blocker, blocked);
  delete from public.fr_reports where reporter = uid;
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
