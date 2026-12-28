-- FLOWRITMO × página do Amazfit (treinos montados no iPhone → relógio, e o tempo de cada etapa de volta).
-- amazfit_relogios: cada relógio tem uma chave própria (guardamos só o hash). O código de 6 números liga a chave à conta.
-- amazfit_planos: os treinos de cada atleta, já no formato do relógio.
-- amazfit_resultados: trechos feitos no relógio; o iPhone junta com o treino que a Zepp manda.

create table if not exists public.amazfit_relogios (
  chave_hash text primary key,
  codigo text unique,
  codigo_ate timestamptz,
  user_id uuid references auth.users(id) on delete cascade,
  criado timestamptz not null default now()
);
alter table public.amazfit_relogios enable row level security;
create index if not exists amazfit_relogios_user on public.amazfit_relogios (user_id);

create table if not exists public.amazfit_planos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  planos jsonb not null,
  atualizado timestamptz not null default now()
);
alter table public.amazfit_planos enable row level security;

create table if not exists public.amazfit_resultados (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  dados jsonb not null,
  recebido timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.amazfit_resultados enable row level security;
drop policy if exists "amazfit: dono lê" on public.amazfit_resultados;
create policy "amazfit: dono lê" on public.amazfit_resultados for select using (auth.uid() = user_id);

create table if not exists public.amazfit_tentativas (
  user_id uuid not null references auth.users(id) on delete cascade,
  quando timestamptz not null default now()
);
alter table public.amazfit_tentativas enable row level security;

-- Digitar no iPhone o código que apareceu no relógio. No máximo 10 tentativas por hora.
create or replace function public.amazfit_ligar(p_codigo text)
returns text language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); n int;
begin
  if u is null then return 'login'; end if;
  delete from amazfit_tentativas where quando < now() - interval '1 hour';
  if (select count(*) from amazfit_tentativas where user_id = u) >= 10 then return 'espere'; end if;
  insert into amazfit_tentativas (user_id) values (u);
  update amazfit_relogios set user_id = u, codigo = null, codigo_ate = null
   where codigo = regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g') and codigo_ate > now() and user_id is null;
  get diagnostics n = row_count;
  return case when n = 1 then 'ok' else 'errado' end;
end $$;

create or replace function public.amazfit_salvar(p_planos jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null or jsonb_typeof(p_planos) <> 'array' or length(p_planos::text) > 60000 then return false; end if;
  if not exists (select 1 from amazfit_relogios where user_id = u) then return false; end if;
  insert into amazfit_planos (user_id, planos) values (u, p_planos)
  on conflict (user_id) do update set planos = excluded.planos, atualizado = now();
  return true;
end $$;

create or replace function public.amazfit_status()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from amazfit_relogios where user_id = auth.uid());
$$;

create or replace function public.amazfit_desligar()
returns void language sql security definer set search_path = public as $$
  delete from amazfit_relogios where user_id = auth.uid();
  delete from amazfit_planos where user_id = auth.uid();
$$;

revoke all on function public.amazfit_ligar(text), public.amazfit_salvar(jsonb), public.amazfit_status(), public.amazfit_desligar() from public, anon;
grant execute on function public.amazfit_ligar(text), public.amazfit_salvar(jsonb), public.amazfit_status(), public.amazfit_desligar() to authenticated;
