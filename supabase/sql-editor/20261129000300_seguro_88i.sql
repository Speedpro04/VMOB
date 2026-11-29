-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261129000300_seguro_88i.sql com trava:
--   recusa se não for o banco da VMob
--   recusa se a migration anterior faltar (função public.painel_seguro)
--   recusa se já foi aplicada (tabela public.insurance_events já existe).
-- A integração nasce DESLIGADA: nada é enviado à 88i até alguém ligar.
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.driver_applications') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.partner_locations') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob).';
  end if;
  if to_regprocedure('public.painel_seguro(smallint)') is null then
    raise exception 'Falta aplicar antes a migration 20261129000200_painel_seguro_e_alertas.';
  end if;
  if to_regclass('public.insurance_events') is not null then
    raise exception 'Migration 20261129000300_seguro_88i já aplicada: insurance_events existe.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Seguro por corrida pronto para ligar à 88i (29/11/2026)
-- PRD 3.2: seguradora 88i, pay-per-use, custo em três partes iguais.
-- Em aberto no PRD: valor, coberturas e a forma de integração. Por isso aqui
-- não há endereço de API nem campo da 88i: só o que não depende deles.
--
--   - public.insurance_config   uma linha: integração ligada ou não, ambiente.
--   - public.insurance_events   fila de saída (outbox) por corrida:
--                                 inicio       passageiro embarcou (in_progress)
--                                 fim          corrida concluída
--                                 interrompida cancelada depois do embarque
--     Com a integração desligada, o evento nasce "sem_integracao": a corrida
--     rodou sem seguro emitido e o painel mostra isso. Nada é enviado depois,
--     porque seguro retroativo não existe.
--   - public.seguro_pegar_eventos() e public.seguro_registrar_resultado():
--     o robô de envio (Edge Function, service_role) pega os pendentes e
--     devolve o que a 88i respondeu. Só service_role chama.
--
-- Dinheiro (prêmio, divisão em três, desconto do repasse) é do VMob Pay, pelo
-- contrato. Aqui o valor do prêmio fica só como informação devolvida pela 88i.
-- Passo a passo para ligar: docs/seguro-88i.md.
-- =============================================================================

create table public.insurance_config (
  id          boolean     primary key default true check (id),
  provider    text        not null default '88i' check (provider = '88i'),
  modality    text        not null default 'pay_per_use' check (modality = 'pay_per_use'),
  enabled     boolean     not null default false,
  environment text        not null default 'sandbox' check (environment in ('sandbox', 'producao')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid        references auth.users (id)
);

comment on table public.insurance_config is
  'Integração do seguro por corrida (88i, pay-per-use). Uma linha só. Credenciais nunca aqui: ficam nos secrets das Edge Functions.';

insert into public.insurance_config default values;

create table public.insurance_events (
  id            bigint      generated always as identity primary key,
  ride_id       uuid        not null references public.rides (id),
  kind          text        not null check (kind in ('inicio', 'fim', 'interrompida')),
  occurred_at   timestamptz not null,
  status        text        not null
                check (status in ('sem_integracao', 'pendente', 'enviando', 'enviado', 'erro')),
  environment   text        check (environment in ('sandbox', 'producao')),
  attempts      smallint    not null default 0,
  external_id   text        check (length(external_id) <= 200),
  premium_cents integer     check (premium_cents >= 0),
  last_error    text        check (length(last_error) <= 1000),
  response      jsonb,
  created_at    timestamptz not null default now(),
  sent_at       timestamptz,
  unique (ride_id, kind)
);

comment on table public.insurance_events is
  'Fila de saída do seguro por corrida. Escrita pelo banco (gatilho nas corridas) e pelo robô de envio com service_role.';
comment on column public.insurance_events.premium_cents is
  'Prêmio informado pela 88i na resposta, só para conferência. A cobrança e a divisão são do VMob Pay.';

create index insurance_events_fila_idx on public.insurance_events (id) where status = 'pendente';
create index insurance_events_status_idx on public.insurance_events (status, created_at desc);

-- -----------------------------------------------------------------------------
-- Gatilho: a corrida gera os eventos do seguro sozinha
-- -----------------------------------------------------------------------------
create function private.evento_do_seguro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg  public.insurance_config%rowtype;
  tipo text;
  quando timestamptz;
begin
  if new.status = old.status then
    return null;
  end if;
  if new.status = 'in_progress' then
    tipo := 'inicio';     quando := new.started_at;
  elsif new.status = 'completed' then
    tipo := 'fim';        quando := new.finished_at;
  elsif new.status = 'cancelled' and old.status = 'in_progress' then
    tipo := 'interrompida'; quando := new.finished_at;
  else
    return null;
  end if;

  select * into cfg from public.insurance_config;
  insert into public.insurance_events (ride_id, kind, occurred_at, status, environment)
  values (new.id, tipo, coalesce(quando, now()),
          case when cfg.enabled then 'pendente' else 'sem_integracao' end,
          case when cfg.enabled then cfg.environment end)
  on conflict (ride_id, kind) do nothing;
  return null;
end;
$$;

create trigger rides_seguro
  after update of status on public.rides
  for each row execute function private.evento_do_seguro();

-- -----------------------------------------------------------------------------
-- Robô de envio (Edge Function com service_role)
-- -----------------------------------------------------------------------------
create function private.exigir_servico()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role' then
    raise exception 'só o robô do seguro (service_role) chama esta função' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- Pega até p_limite eventos pendentes e os marca como "enviando". Dois robôs ao
-- mesmo tempo nunca pegam o mesmo evento (skip locked). Um evento preso em
-- "enviando" há mais de 10 minutos volta para a fila.
create function public.seguro_pegar_eventos(p_limite integer default 20)
returns table (
  evento_id bigint, tipo text, momento timestamptz, ambiente text, tentativa smallint,
  corrida_id uuid, cidade_ibge integer, modal text,
  embarque text, destino text, distancia_km numeric, pedida_em timestamptz,
  embarcou_em timestamptz, terminou_em timestamptz,
  passageiro_id uuid, motorista_id uuid, placa text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.exigir_servico();

  update public.insurance_events set status = 'pendente'
   where status = 'enviando' and sent_at < now() - interval '10 minutes';

  return query
  with lote as (
    select e.id from public.insurance_events e
     where e.status = 'pendente'
     order by e.id
     limit greatest(1, least(coalesce(p_limite, 20), 100))
     for update skip locked
  ), marcados as (
    update public.insurance_events e
       set status = 'enviando', attempts = e.attempts + 1, sent_at = now()
      from lote where e.id = lote.id
    returning e.*
  )
  select m.id, m.kind, m.occurred_at, m.environment, m.attempts,
         r.id, c.ibge_code, r.modal,
         r.origin_label, r.dest_label, r.distance_km, r.requested_at,
         r.started_at, r.finished_at,
         r.passenger_id, r.driver_id, a.vehicle_plate
    from marcados m
    join public.rides r on r.id = m.ride_id
    join public.cities c on c.id = r.city_id
    left join public.driver_applications a on a.partner_id = r.driver_id
   order by m.id;
end;
$$;

-- Devolve o resultado de um envio. Erro volta para a fila até 5 tentativas.
create function public.seguro_registrar_resultado(
  p_evento bigint, p_ok boolean, p_external_id text default null,
  p_premio_centavos integer default null, p_resposta jsonb default null, p_erro text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.insurance_events%rowtype;
  novo text;
begin
  perform private.exigir_servico();
  select * into e from public.insurance_events where id = p_evento for update;
  if not found or e.status <> 'enviando' then
    raise exception 'evento % não está em envio', p_evento using errcode = 'check_violation';
  end if;

  novo := case when p_ok then 'enviado' when e.attempts >= 5 then 'erro' else 'pendente' end;
  update public.insurance_events
     set status = novo,
         external_id = coalesce(p_external_id, external_id),
         premium_cents = coalesce(p_premio_centavos, premium_cents),
         response = p_resposta,
         last_error = case when p_ok then null else left(p_erro, 1000) end
   where id = p_evento;
  return novo;
end;
$$;

-- Equipe: tentar de novo os que deram erro (depois de corrigir a causa).
create function public.seguro_reenviar_erros()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not private.has_staff_role(array['ops', 'admin']) then
    raise exception 'só ops ou admin reenvia o seguro' using errcode = 'insufficient_privilege';
  end if;
  update public.insurance_events set status = 'pendente', attempts = 0 where status = 'erro';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Painel: estado da integração
-- -----------------------------------------------------------------------------
create function public.painel_integracao_seguro()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg public.insurance_config%rowtype;
  contagem jsonb;
  erros jsonb;
begin
  perform private.exigir_equipe();
  select * into cfg from public.insurance_config;

  select jsonb_object_agg(s, coalesce(n, 0)) into contagem
    from unnest(array['sem_integracao', 'pendente', 'enviando', 'enviado', 'erro']) s
    left join (select status, count(*) n from public.insurance_events
                where created_at > now() - interval '30 days' group by status) t on t.status = s;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'corrida', ride_id, 'tipo', kind, 'tentativas', attempts,
           'erro', last_error, 'quando', occurred_at) order by id desc), '[]')
    into erros
    from (select * from public.insurance_events where status = 'erro' order by id desc limit 20) t;

  return jsonb_build_object(
    'ligada', cfg.enabled, 'ambiente', cfg.environment, 'seguradora', cfg.provider,
    'modalidade', cfg.modality, 'atualizada_em', cfg.updated_at,
    'ultimos_30_dias', contagem, 'erros', erros);
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS, privilégios e auditoria
-- -----------------------------------------------------------------------------
alter table public.insurance_config enable row level security;
alter table public.insurance_events enable row level security;
revoke all on public.insurance_config, public.insurance_events from anon, authenticated;

grant select on public.insurance_config, public.insurance_events to authenticated;
-- Ligar e desligar: só admin, pelo SQL Editor ou pelo painel no futuro.
grant update (enabled, environment) on public.insurance_config to authenticated;

create policy insurance_config_ler on public.insurance_config
  for select to authenticated using ((select private.has_staff_role(array['support', 'ops', 'admin'])));
create policy insurance_config_admin on public.insurance_config
  for update to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));
create policy insurance_events_ler on public.insurance_events
  for select to authenticated using ((select private.has_staff_role(array['support', 'ops', 'admin'])));

create function private.carimbo_config_seguro()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger insurance_config_carimbo
  before update on public.insurance_config
  for each row execute function private.carimbo_config_seguro();

insert into audit.sensitive_columns values
  ('public', 'insurance_events', 'response', 'Resposta da seguradora pode conter dado pessoal');

select audit.enable('public.insurance_config');
select audit.enable('public.insurance_events');

revoke all on function private.evento_do_seguro() from public;
revoke all on function private.exigir_servico() from public;
revoke all on function private.carimbo_config_seguro() from public;
revoke all on function public.seguro_pegar_eventos(integer) from public, anon, authenticated;
revoke all on function public.seguro_registrar_resultado(bigint, boolean, text, integer, jsonb, text) from public, anon, authenticated;
revoke all on function public.seguro_reenviar_erros() from public, anon;
revoke all on function public.painel_integracao_seguro() from public, anon;
grant execute on function public.seguro_pegar_eventos(integer) to service_role;
grant execute on function public.seguro_registrar_resultado(bigint, boolean, text, integer, jsonb, text) to service_role;
grant execute on function public.seguro_reenviar_erros() to authenticated;
grant execute on function public.painel_integracao_seguro() to authenticated, service_role;

commit;
