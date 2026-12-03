-- Abono de jornada (03/12/2026).
--
-- Problema: o histórico de turnos (shift_events) é somente inclusão, por auditoria. Quando um
-- defeito do sistema deixa o motorista marcado "Em corrida" sem estar trabalhando (aconteceu de
-- 23/11 a 02/12/2026 com o motorista do piloto), esse tempo entra na conta das 12 horas e o
-- bloqueia, e ninguém pode apagar os eventos.
--
-- Solução: a equipe de operações registra um abono, um período em que o tempo Online ou Em corrida
-- não conta para a jornada, com o motivo. O histórico original fica intacto; o abono também é
-- somente inclusão e auditado. As funções da jornada passam a descontar os períodos abonados, e
-- com isso o limite de 12 horas, o descanso de 11 horas e o robô das 12 horas seguem a conta nova.

create table public.shift_credits (
  id          bigint      generated always as identity primary key,
  partner_id  uuid        not null references public.profiles (id),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text        not null check (length(btrim(reason)) between 3 and 500),
  created_by  uuid        references auth.users (id),
  created_at  timestamptz not null default now(),
  constraint shift_credits_periodo check (ends_at > starts_at and ends_at - starts_at <= interval '31 days')
);

comment on table public.shift_credits is
  'Abonos de jornada: períodos em que o tempo Online ou Em corrida não conta para o limite de 12 horas. Só a equipe de operações registra, por public.abonar_jornada. Somente inclusão.';

create index shift_credits_partner_idx on public.shift_credits (partner_id, ends_at);

create trigger shift_credits_append_only
  before update or delete on public.shift_credits
  for each row execute function private.forbid_mutation();

alter table public.shift_credits enable row level security;
revoke all on public.shift_credits from anon, authenticated;
grant select on public.shift_credits to authenticated;

-- O motorista vê os próprios abonos; a equipe vê todos. Ninguém grava direto: só pela função.
create policy shift_credits_ler on public.shift_credits
  for select to authenticated
  using (partner_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

select audit.enable('public.shift_credits', 'partner_id');

insert into audit.sensitive_columns values
  ('public', 'shift_credits', 'reason', 'Texto livre pode conter dado pessoal');

-- -----------------------------------------------------------------------------
-- Trechos trabalhados, já sem os períodos abonados
-- -----------------------------------------------------------------------------
create function private.trechos_trabalhados(p_partner uuid, p_ini timestamptz, p_fim timestamptz)
returns setof tstzrange
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select coalesce(
      (select max(e.occurred_at) from public.shift_events e
        where e.partner_id = p_partner and e.occurred_at <= p_ini),
      p_ini) as desde
  ), ev as (
    select e.status, e.occurred_at as ini,
           lead(e.occurred_at) over (order by e.occurred_at, e.id) as prox
      from public.shift_events e, base
     where e.partner_id = p_partner
       and e.occurred_at >= base.desde
       and e.occurred_at <= p_fim
  ), trabalho as (
    select coalesce(range_agg(tstzrange(greatest(ini, p_ini), least(coalesce(prox, p_fim), p_fim))),
                    '{}'::tstzmultirange) as m
      from ev
     where status in ('online', 'on_ride')
       and coalesce(prox, p_fim) > p_ini
       and greatest(ini, p_ini) < least(coalesce(prox, p_fim), p_fim)
  ), abono as (
    select coalesce(range_agg(tstzrange(c.starts_at, c.ends_at)), '{}'::tstzmultirange) as m
      from public.shift_credits c
     where c.partner_id = p_partner
       and c.starts_at < p_fim
       and c.ends_at > p_ini
  )
  select r from trabalho, abono, unnest(trabalho.m - abono.m) as r;
$$;

create or replace function private.segundos_trabalhados(p_partner uuid, p_ini timestamptz, p_fim timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(extract(epoch from upper(t) - lower(t))), 0)::integer
    from private.trechos_trabalhados(p_partner, p_ini, p_fim) t;
$$;

create or replace function private.fim_do_limite_diario(p_partner uuid, p_agora timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  limite  constant integer := 43200;
  janela  constant interval := interval '24 hours';
  excesso integer;
  trecho  tstzrange;
  duracao integer;
begin
  excesso := private.segundos_trabalhados(p_partner, p_agora - janela, p_agora) - limite;
  if excesso < 0 then
    return null;
  end if;

  for trecho in
    select t from private.trechos_trabalhados(p_partner, p_agora - janela, p_agora) t order by lower(t)
  loop
    duracao := extract(epoch from upper(trecho) - lower(trecho))::integer;
    if duracao > excesso then
      return lower(trecho) + make_interval(secs => excesso + 1) + janela;
    end if;
    excesso := excesso - duracao;
  end loop;

  return p_agora;
end;
$$;

-- -----------------------------------------------------------------------------
-- Registro do abono, só pela equipe de operações
-- -----------------------------------------------------------------------------
create function public.abonar_jornada(p_motorista uuid, p_inicio timestamptz, p_fim timestamptz, p_motivo text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  servico boolean := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';
  novo    bigint;
begin
  if not (servico or private.has_staff_role(array['ops', 'admin'])) then
    raise exception 'só a equipe de operações abona jornada' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_motorista and p.kind = 'driver') then
    raise exception 'motorista não encontrado' using errcode = 'check_violation';
  end if;
  if p_fim > clock_timestamp() then
    raise exception 'o abono só vale para tempo que já passou' using errcode = 'check_violation';
  end if;

  insert into public.shift_credits (partner_id, starts_at, ends_at, reason, created_by)
  values (p_motorista, p_inicio, p_fim, btrim(p_motivo), auth.uid())
  returning id into novo;
  return novo;
end;
$$;

revoke all on function private.trechos_trabalhados(uuid, timestamptz, timestamptz) from public;
revoke all on function private.segundos_trabalhados(uuid, timestamptz, timestamptz) from public;
revoke all on function private.fim_do_limite_diario(uuid, timestamptz) from public;
revoke all on function public.abonar_jornada(uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.abonar_jornada(uuid, timestamptz, timestamptz, text) to authenticated;
