-- FLOWRITMO — tabelas no projeto Supabase do easytime (mesmo login).
-- Tudo com prefixo fr_ para não tocar nas tabelas/funções do easytime.
-- Já aplicado. Para recriar: SQL Editor > New query > colar > Run.

create table if not exists public.fr_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  weight_kg numeric(5,1),
  height_cm integer,
  birth_date date,
  sex text check (sex in ('M','F')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.fr_profiles enable row level security;

drop policy if exists fr_profiles_select on public.fr_profiles;
create policy fr_profiles_select on public.fr_profiles for select using (auth.uid() = id);
drop policy if exists fr_profiles_insert on public.fr_profiles;
create policy fr_profiles_insert on public.fr_profiles for insert with check (auth.uid() = id);
drop policy if exists fr_profiles_update on public.fr_profiles;
create policy fr_profiles_update on public.fr_profiles for update using (auth.uid() = id);

-- Exclusão de conta pelo app (exigência da Apple).
-- Apaga os dados do FLOWRITMO; só apaga o login se a pessoa não administra nenhum box no easytime.
create or replace function public.fr_delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'não autenticado'; end if;
  delete from public.fr_profiles where id = uid;
  if not exists (select 1 from public.profiles p where p.user_id = uid and (p.box_id is not null or p.is_owner)) then
    delete from auth.users where id = uid;
  end if;
end $$;

revoke all on function public.fr_delete_my_account() from public, anon;
grant execute on function public.fr_delete_my_account() to authenticated;
