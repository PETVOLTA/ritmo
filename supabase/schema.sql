-- FLOWRITMO — banco de dados (rodar uma vez no Supabase: SQL Editor > New query > colar > Run)

-- Perfil do atleta (1 linha por usuário)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  weight_kg numeric(5,1),
  height_cm integer,
  birth_date date,
  sex text check (sex in ('M','F')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- cada um só vê e edita o próprio perfil (amigos virão na fase social)
drop policy if exists "perfil: dono lê" on public.profiles;
create policy "perfil: dono lê" on public.profiles for select using (auth.uid() = id);
drop policy if exists "perfil: dono cria" on public.profiles;
create policy "perfil: dono cria" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "perfil: dono edita" on public.profiles;
create policy "perfil: dono edita" on public.profiles for update using (auth.uid() = id);

-- cria o perfil automaticamente quando alguém se cadastra (com o nome informado)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name) values (new.id, new.raw_user_meta_data->>'name')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- exclusão de conta pelo próprio usuário (exigência da Apple)
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
