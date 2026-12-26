-- FLOWRITMO: treino enviado por link (personal → aluno). Pode rodar de novo sem estragar nada.
-- Cada linha é um treino que alguém escolheu compartilhar; quem tem o código lê, ninguém consegue listar.
create table if not exists public.fr_shared_plans (
  code text primary key default upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 10)),
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 60000),
  created_at timestamptz not null default now()
);
create index if not exists fr_shared_plans_owner on public.fr_shared_plans (owner, created_at desc);
alter table public.fr_shared_plans enable row level security;
drop policy if exists fr_shared_plans_select on public.fr_shared_plans;
create policy fr_shared_plans_select on public.fr_shared_plans for select to authenticated using (owner = auth.uid());
drop policy if exists fr_shared_plans_insert on public.fr_shared_plans;
create policy fr_shared_plans_insert on public.fr_shared_plans for insert to authenticated with check (owner = auth.uid());
drop policy if exists fr_shared_plans_delete on public.fr_shared_plans;
create policy fr_shared_plans_delete on public.fr_shared_plans for delete to authenticated using (owner = auth.uid());
revoke all on public.fr_shared_plans from anon;

-- limite contra abuso: 60 envios por dia por pessoa
create or replace function public.fr_shared_plans_limite() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.fr_shared_plans where owner = new.owner and created_at > now() - interval '1 day') >= 60 then
    raise exception 'limite de envios do dia';
  end if;
  return new;
end $$;
drop trigger if exists fr_shared_plans_limite on public.fr_shared_plans;
create trigger fr_shared_plans_limite before insert on public.fr_shared_plans for each row execute function public.fr_shared_plans_limite();
revoke execute on function public.fr_shared_plans_limite() from public, anon, authenticated;

-- lê um treino pelo código exato (o site e o app usam)
create or replace function public.fr_shared_plan(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select payload from public.fr_shared_plans where code = upper(p_code) and length(p_code) = 10
$$;
revoke execute on function public.fr_shared_plan(text) from public;
grant execute on function public.fr_shared_plan(text) to anon, authenticated;
