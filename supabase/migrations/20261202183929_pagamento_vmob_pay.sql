-- =============================================================================
-- VMob | Pagamento pelo VMob Pay, lado do banco (02/12/2026)
-- Contrato VMob x VMob Pay v0.2 (23/11/2026), guia de integração v1.1 (02/12/2026)
-- e política de cancelamento e estorno v0.1 (13/11/2026), entregues pelo Pay.
--
-- A VMob nunca mexe em dinheiro: manda ao Pay os valores que calculou e guarda
-- só pay_reference, pay_status e pay_version da corrida.
--
--   - public.pay_config         uma linha: integração ligada ou não e quais formas
--                               (Pix, dinheiro) o passageiro pode escolher.
--                               Nasce DESLIGADA: com ela desligada, o pedido de
--                               corrida funciona exatamente como antes.
--   - rides                     estado novo 'awaiting_payment' (a corrida só vai
--                               aos motoristas depois do Pix pago, ou do dinheiro
--                               registrado no Pay); chegada do motorista ao
--                               embarque; quem cancelou; cancelamento ou no-show;
--                               entrada na fila dos motoristas (offered_at).
--   - public.pay_outbox         fila de saída dos fechamentos (complete, cancel),
--                               gravada na mesma transação que fecha a corrida,
--                               com o corpo JSON pronto e fixo.
--   - public.pay_webhook_events avisos recebidos do Pay (event_id único).
--   - public.pay_flags          o que o Pay avisou e a VMob precisa para decidir:
--                               passageiro pode pagar em dinheiro? motorista com
--                               dinheiro pausado? Sem valores em reais.
--   - Funções do robô (Edge Functions com service_role, etapa 2): aplicar o estado
--     que o Pay devolveu, receber um aviso, pegar e devolver a fila, listar o que
--     conferir. Encerramento automático do que venceu, a cada minuto.
--   - Taxas pela política: cancelamento R$ 5,00 depois de 2 min do aceite ou com
--     o motorista no local; no-show a partir de 10 min no local, R$ 5,00 mais
--     R$ 0,35 por minuto a partir do 6º. Motorista que cancela não gera taxa.
--
-- Sem dado pessoal novo: as colunas e tabelas guardam ids, horários e estados.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Configuração
-- -----------------------------------------------------------------------------
create table public.pay_config (
  id           boolean     primary key default true check (id),
  enabled      boolean     not null default false,
  pix_enabled  boolean     not null default true,
  cash_enabled boolean     not null default true,
  updated_at   timestamptz not null default now(),
  updated_by   uuid        references auth.users (id)
);

comment on table public.pay_config is
  'Integração com o VMob Pay. Uma linha só. Segredos nunca aqui: ficam nos secrets das Edge Functions.';
comment on column public.pay_config.enabled is
  'Desligada: o pedido segue como antes (sem forma de pagamento, direto aos motoristas).';

insert into public.pay_config default values;

-- -----------------------------------------------------------------------------
-- Corridas
-- -----------------------------------------------------------------------------
alter table public.rides drop constraint rides_status_check;
alter table public.rides add constraint rides_status_check
  check (status in ('awaiting_payment', 'requested', 'accepted', 'in_progress', 'completed', 'cancelled'));

alter table public.rides drop constraint rides_driver_when_accepted;
alter table public.rides add constraint rides_driver_when_accepted
  check (status in ('awaiting_payment', 'requested', 'cancelled') or driver_id is not null);

alter table public.rides
  add column pay_version       integer     check (pay_version > 0),
  add column offered_at        timestamptz,
  add column driver_arrived_at timestamptz,
  add column cancelled_by      text        check (cancelled_by in ('passenger', 'driver', 'system')),
  add column cancel_kind       text        check (cancel_kind in ('cancel', 'no_show')),
  add constraint rides_pay_status check (pay_status is null or pay_status in (
    'pending', 'held', 'open', 'settled', 'cash_debited',
    'expired', 'cancelled', 'refunded', 'partially_refunded', 'failed'));

comment on column public.rides.pay_version is 'Última version do Pay aplicada; aviso com version menor ou igual é ignorado.';
comment on column public.rides.offered_at is 'Quando a corrida entrou na fila dos motoristas (no pedido, ou quando o pagamento foi confirmado).';
comment on column public.rides.driver_arrived_at is 'Motorista avisou que chegou ao embarque: base da regra dos 2 minutos e do no-show.';
comment on column public.rides.cancelled_by is 'Quem cancelou: passageiro, motorista ou o sistema (Pix vencido, nenhum motorista).';
comment on column public.rides.cancel_kind is 'cancel ou no_show (passageiro não compareceu).';

update public.rides set offered_at = requested_at where offered_at is null;
update public.rides
   set cancelled_by = case when cancel_reason like 'passageiro:%' then 'passenger'
                           when cancel_reason like 'motorista:%' then 'driver' end,
       cancel_kind = 'cancel'
 where status = 'cancelled' and cancelled_by is null;

drop index public.rides_passenger_active_idx;
create index rides_passenger_active_idx
  on public.rides (passenger_id)
  where status in ('awaiting_payment', 'requested', 'accepted', 'in_progress');

create index rides_pay_open_idx on public.rides (requested_at)
  where payment_method is not null and status = 'awaiting_payment';

-- Regras da corrida: o estado novo e a chegada do motorista.
create or replace function private.ride_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Preço fechado não muda depois de gravado.
  if old.quoted_price_cents is not null and (
       new.quoted_price_cents, new.pricing_band, new.pricing_reason,
       new.demand_level, new.rain, new.rain_source, new.quoted_at)
     is distinct from (
       old.quoted_price_cents, old.pricing_band, old.pricing_reason,
       old.demand_level, old.rain, old.rain_source, old.quoted_at)
  then
    raise exception 'preço fechado da corrida % não pode ser alterado', old.id
      using errcode = 'check_violation';
  end if;

  if new.passenger_id <> old.passenger_id or new.city_id <> old.city_id
     or new.modal <> old.modal or new.requested_at <> old.requested_at
     or new.payment_method is distinct from old.payment_method then
    raise exception 'origem da corrida % não pode ser alterada', old.id
      using errcode = 'check_violation';
  end if;

  if new.status <> old.status then
    if not (
         (old.status = 'awaiting_payment' and new.status in ('requested', 'cancelled'))
      or (old.status = 'requested'   and new.status in ('accepted', 'cancelled'))
      or (old.status = 'accepted'    and new.status in ('in_progress', 'cancelled'))
      or (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'transição de status inválida: % -> %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    if new.status = 'requested'   then new.offered_at  := now(); end if;
    if new.status = 'accepted'    then new.accepted_at := now(); end if;
    if new.status = 'in_progress' then new.started_at  := now(); end if;
    if new.status in ('completed', 'cancelled') then new.finished_at := now(); end if;
    if new.status = 'cancelled' and new.cancel_reason is null then
      raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
    end if;
  end if;

  -- Chegada ao embarque: uma vez, com a corrida aceita, e depois não muda.
  if new.driver_arrived_at is distinct from old.driver_arrived_at then
    if old.driver_arrived_at is not null then
      raise exception 'chegada do motorista já foi registrada' using errcode = 'check_violation';
    end if;
    if old.status <> 'accepted' then
      raise exception 'chegada só vale com a corrida aceita e antes do embarque' using errcode = 'check_violation';
    end if;
  end if;

  if old.driver_id is not null and new.driver_id is distinct from old.driver_id then
    raise exception 'motorista da corrida % já foi definido', old.id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- Entrada na fila dos motoristas no pedido.
create function private.ride_offered_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.offered_at := case when new.status = 'requested' then coalesce(new.offered_at, new.requested_at) end;
  return new;
end;
$$;

create trigger rides_offered_at
  before insert on public.rides
  for each row execute function private.ride_offered_at();

-- -----------------------------------------------------------------------------
-- Pagamento: o que o Pay avisou
-- -----------------------------------------------------------------------------
create table public.pay_flags (
  profile_id      uuid        primary key references public.profiles (id),
  cash_allowed    boolean,
  cash_allowed_at timestamptz,
  cash_paused     boolean,
  cash_paused_at  timestamptz
);

comment on table public.pay_flags is
  'Decisões do VMob Pay que a VMob respeita: passageiro com pendência não paga em dinheiro; motorista com saldo no limite não recebe corrida em dinheiro.';

create table public.pay_webhook_events (
  event_id    uuid        primary key,
  type        text        not null check (length(type) <= 100),
  occurred_at timestamptz,
  received_at timestamptz not null default now(),
  payload     jsonb       not null,
  result      text        not null
);

comment on table public.pay_webhook_events is
  'Avisos recebidos do VMob Pay. O event_id único faz um aviso repetido não ser aplicado duas vezes.';

create table public.pay_outbox (
  id          bigint      generated always as identity primary key,
  ride_id     uuid        not null references public.rides (id),
  op          text        not null check (op in ('complete', 'cancel')),
  body        text        not null,
  request_id  uuid        not null default gen_random_uuid(),
  status      text        not null default 'pendente'
              check (status in ('pendente', 'enviando', 'feito', 'erro')),
  attempts    integer     not null default 0,
  next_try_at timestamptz not null default now(),
  sent_at     timestamptz,
  done_at     timestamptz,
  last_status integer,
  last_error  text        check (length(last_error) <= 1000),
  created_at  timestamptz not null default now(),
  unique (ride_id, op)
);

comment on table public.pay_outbox is
  'Fila de saída dos fechamentos para o VMob Pay. O corpo é gerado uma vez e reenviado igual em toda tentativa.';

create index pay_outbox_fila_idx on public.pay_outbox (next_try_at) where status = 'pendente';
create index pay_outbox_status_idx on public.pay_outbox (status, created_at desc);

-- -----------------------------------------------------------------------------
-- Taxas e corpo dos fechamentos
-- -----------------------------------------------------------------------------
create function private.iso_utc(p timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

-- Taxas do cancelamento pela política (seções 2, 3 e 4). Lista vazia = grátis.
create function private.taxas_do_cancelamento(r public.rides, p_quando timestamptz)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  taxa            constant integer  := 500;                    -- R$ 5,00
  gratis_depois   constant interval := interval '2 minutes';  -- do aceite
  espera_gratis   constant integer  := 5;                      -- minutos no local
  minuto_espera   constant integer  := 35;                     -- R$ 0,35
  minutos integer;
  itens jsonb := '[]'::jsonb;
begin
  if r.cancelled_by is distinct from 'passenger' and r.cancel_kind is distinct from 'no_show' then
    return itens;  -- motorista ou sistema: grátis
  end if;

  if r.cancel_kind = 'no_show' then
    minutos := greatest(0, floor(extract(epoch from p_quando - r.driver_arrived_at) / 60)::integer - espera_gratis);
    itens := jsonb_build_array(jsonb_build_object('kind', 'no_show_fee', 'amount_cents', taxa));
    if minutos > 0 then
      itens := itens || jsonb_build_array(jsonb_build_object('kind', 'wait', 'amount_cents', minutos * minuto_espera));
    end if;
    return itens;
  end if;

  if r.accepted_at is not null
     and (r.driver_arrived_at is not null or p_quando - r.accepted_at > gratis_depois) then
    itens := jsonb_build_array(jsonb_build_object('kind', 'cancel_fee', 'amount_cents', taxa));
  end if;
  return itens;
end;
$$;

-- Ao fechar uma corrida com pagamento, grava o aviso ao Pay na mesma transação.
create function private.fechamento_para_o_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  corpo jsonb;
begin
  if new.status = old.status or new.payment_method is null
     or new.status not in ('completed', 'cancelled') then
    return null;
  end if;

  if new.status = 'completed' then
    corpo := jsonb_build_object(
      'driver_id',    new.driver_id,
      'completed_at', private.iso_utc(new.finished_at),
      'items',        jsonb_build_array(jsonb_build_object('kind', 'fare', 'amount_cents', new.quoted_price_cents)));
    insert into public.pay_outbox (ride_id, op, body) values (new.id, 'complete', corpo::text)
      on conflict (ride_id, op) do nothing;
  else
    corpo := jsonb_build_object(
      'kind',              coalesce(new.cancel_kind, 'cancel'),
      'cancelled_by',      coalesce(new.cancelled_by, 'system'),
      'cancelled_at',      private.iso_utc(new.finished_at),
      'driver_id',         new.driver_id,
      'accepted_at',       private.iso_utc(new.accepted_at),
      'driver_arrived_at', private.iso_utc(new.driver_arrived_at),
      'items',             private.taxas_do_cancelamento(new, new.finished_at));
    insert into public.pay_outbox (ride_id, op, body) values (new.id, 'cancel', corpo::text)
      on conflict (ride_id, op) do nothing;
  end if;
  return null;
end;
$$;

create trigger rides_pay_fechamento
  after update of status on public.rides
  for each row execute function private.fechamento_para_o_pay();

-- -----------------------------------------------------------------------------
-- Aplicar o estado que o Pay devolveu (resposta ou aviso), pela version
-- -----------------------------------------------------------------------------
create function private.pay_aplicar_estado(p_ride uuid, p_estado jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      public.rides;
  versao integer := (p_estado ->> 'version')::integer;
  novo   text;
begin
  select * into r from public.rides where id = p_ride for update;
  if not found or r.payment_method is null then
    return 'ignorado';
  end if;
  if versao is null or versao <= coalesce(r.pay_version, 0) then
    return 'antigo';
  end if;

  novo := coalesce(p_estado ->> 'pay_status', r.pay_status);
  update public.rides
     set pay_reference = coalesce(p_estado ->> 'pay_reference', pay_reference),
         pay_status    = novo,
         pay_version   = versao
   where id = p_ride;

  if r.status = 'awaiting_payment' then
    if (r.payment_method = 'pix' and novo = 'held') or (r.payment_method = 'cash' and novo = 'open') then
      perform set_config('vmob.audit_reason', 'pagamento confirmado pelo VMob Pay', true);
      update public.rides set status = 'requested' where id = p_ride;
    elsif novo in ('expired', 'cancelled', 'failed') then
      perform set_config('vmob.audit_reason', 'pagamento não confirmado: ' || novo, true);
      update public.rides
         set status = 'cancelled', cancelled_by = 'system', cancel_kind = 'cancel',
             cancel_reason = 'sistema: pagamento não confirmado (' || novo || ')'
       where id = p_ride;
    end if;
  end if;
  return 'aplicado';
end;
$$;

-- -----------------------------------------------------------------------------
-- Funções do robô (Edge Functions com service_role)
-- -----------------------------------------------------------------------------

-- Estado devolvido pelo Pay na abertura (5.1), na consulta (5.5) ou no fechamento.
create function public.pay_aplicar(p_corrida uuid, p_estado jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.pay_aplicar_estado(p_corrida, p_estado);
end;
$$;

-- Um aviso do Pay (seção 7 do guia), já com a assinatura conferida.
-- Devolve 'aplicado', 'repetido', 'antigo' ou 'ignorado'; qualquer um vale 200.
create function public.pay_aviso(p_evento jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  evento  uuid := (p_evento ->> 'event_id')::uuid;
  tipo    text := p_evento ->> 'type';
  quando  timestamptz := (p_evento ->> 'occurred_at')::timestamptz;
  dados   jsonb := coalesce(p_evento -> 'data', '{}'::jsonb);
  corrida uuid;
  perfil  uuid;
  n       integer;
  res     text := 'aplicado';
begin
  if evento is null or tipo is null then
    raise exception 'aviso sem event_id ou type' using errcode = 'invalid_parameter_value';
  end if;

  -- Corrida que a VMob não conhece: 200 sem gravar nada (guia 7.2, passo 6).
  if tipo in ('ride.payment_updated', 'ride.extras_updated') then
    corrida := (dados ->> 'ride_id')::uuid;
    if not exists (select 1 from public.rides where id = corrida) then
      return 'ignorado';
    end if;
  end if;

  insert into public.pay_webhook_events (event_id, type, occurred_at, payload, result)
  values (evento, left(tipo, 100), quando, p_evento, 'recebido')
  on conflict (event_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    return 'repetido';
  end if;

  if tipo in ('ride.payment_updated', 'ride.extras_updated') then
    res := private.pay_aplicar_estado(corrida, dados);

  elsif tipo = 'passenger.pendings_updated' then
    perfil := (dados ->> 'passenger_id')::uuid;
    if exists (select 1 from public.profiles where id = perfil) then
      insert into public.pay_flags (profile_id, cash_allowed, cash_allowed_at)
      values (perfil, (dados ->> 'cash_allowed')::boolean, quando)
      on conflict (profile_id) do update
        set cash_allowed = excluded.cash_allowed, cash_allowed_at = excluded.cash_allowed_at
        where public.pay_flags.cash_allowed_at is null
           or public.pay_flags.cash_allowed_at < excluded.cash_allowed_at;
    else
      res := 'ignorado';
    end if;

  elsif tipo in ('driver.cash_paused', 'driver.cash_resumed') then
    perfil := (dados ->> 'driver_id')::uuid;
    if exists (select 1 from public.profiles where id = perfil) then
      insert into public.pay_flags (profile_id, cash_paused, cash_paused_at)
      values (perfil, tipo = 'driver.cash_paused', quando)
      on conflict (profile_id) do update
        set cash_paused = excluded.cash_paused, cash_paused_at = excluded.cash_paused_at
        where public.pay_flags.cash_paused_at is null
           or public.pay_flags.cash_paused_at < excluded.cash_paused_at;
    else
      res := 'ignorado';
    end if;

  else
    res := 'desconhecido';  -- tipo novo: guarda e responde 200
  end if;

  update public.pay_webhook_events set result = res where event_id = evento;
  return res;
end;
$$;

-- Saldo consultado na hora (5.7): o motorista abriu o app ou ficou online.
create function public.pay_motorista_dinheiro(p_motorista uuid, p_pausado boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.pay_flags (profile_id, cash_paused, cash_paused_at)
  values (p_motorista, p_pausado, now())
  on conflict (profile_id) do update
    set cash_paused = excluded.cash_paused, cash_paused_at = excluded.cash_paused_at;
end;
$$;

-- Pega até p_limite fechamentos para enviar e os marca como "enviando". Dois
-- robôs nunca pegam o mesmo (skip locked); preso há 10 min volta para a fila.
create function public.pay_fila_pegar(p_limite integer default 20)
returns table (fila_id bigint, corrida_id uuid, operacao text, corpo text, request_id uuid, tentativa integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pay_outbox set status = 'pendente'
   where status = 'enviando' and sent_at < now() - interval '10 minutes';

  return query
  with lote as (
    select o.id from public.pay_outbox o
     where o.status = 'pendente' and o.next_try_at <= now()
     order by o.next_try_at, o.id
     limit greatest(1, least(coalesce(p_limite, 20), 100))
     for update skip locked
  ), marcados as (
    update public.pay_outbox o
       set status = 'enviando', attempts = o.attempts + 1, sent_at = now()
      from lote where o.id = lote.id
    returning o.*
  )
  select m.id, m.ride_id, m.op, m.body, m.request_id, m.attempts
    from marcados m
   order by m.next_try_at, m.id;
end;
$$;

-- Devolve o resultado de um envio (guia 10.2).
--   200                          feito; aplica o estado devolvido
--   404 ride_not_found no cancel feito (a corrida nunca chegou ao Pay)
--   sem resposta, 429, 5xx       volta para a fila: 1 s, 2 s, 4 s... até 5 min, por 24 h
--   o resto (400, 401, 409, 422) erro: não repete; a operação resolve
create function public.pay_fila_resultado(p_fila bigint, p_http integer, p_resposta jsonb default null, p_erro text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o    public.pay_outbox;
  novo text;
  espera double precision;
begin
  select * into o from public.pay_outbox where id = p_fila for update;
  if not found or o.status <> 'enviando' then
    raise exception 'fechamento % não está em envio', p_fila using errcode = 'check_violation';
  end if;

  if p_http = 200 then
    novo := 'feito';
    perform private.pay_aplicar_estado(o.ride_id, p_resposta);
  elsif p_http = 404 and o.op = 'cancel' and p_resposta ->> 'error' = 'ride_not_found' then
    novo := 'feito';
  elsif p_http is null or p_http in (429, 500, 502, 503, 504) then
    novo := case when o.created_at < now() - interval '24 hours' then 'erro' else 'pendente' end;
  else
    novo := 'erro';
  end if;

  espera := least(300, power(2, greatest(o.attempts - 1, 0))) * (0.8 + random() * 0.4);
  update public.pay_outbox
     set status      = novo,
         last_status = p_http,
         last_error  = case when novo = 'feito' then null
                            else left(coalesce(p_erro, p_resposta ->> 'error', 'sem resposta'), 1000) end,
         done_at     = case when novo = 'feito' then now() end,
         next_try_at = case when novo = 'pendente' then now() + make_interval(secs => espera) else next_try_at end
   where id = p_fila;

  if novo = 'erro' then
    perform audit.log_event('pay_fechamento_recusado',
      jsonb_build_object('fila', o.id, 'operacao', o.op, 'http', p_http,
                         'erro', coalesce(p_resposta ->> 'error', p_erro)),
      o.ride_id::text);
  end if;
  return novo;
end;
$$;

-- Corridas a conferir com GET /v1/rides/{id} (guia 10.3): fechadas nas últimas
-- 72 h sem estado fechado no Pay, e as que esperam pagamento há mais de 15 min.
create function public.pay_para_conferir(p_limite integer default 100)
returns table (corrida_id uuid, status text, pay_status text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.pay_status
    from public.rides r
   where r.payment_method is not null
     and ((r.status in ('completed', 'cancelled')
           and r.finished_at > now() - interval '72 hours'
           and coalesce(r.pay_status, '') not in ('settled', 'cash_debited', 'expired', 'cancelled',
                                                  'refunded', 'partially_refunded', 'failed')
           and not exists (select 1 from public.pay_outbox o
                            where o.ride_id = r.id and o.status = 'feito' and o.last_status = 404))
          or (r.status = 'awaiting_payment' and r.requested_at < now() - interval '15 minutes'))
   order by r.requested_at
   limit greatest(1, least(coalesce(p_limite, 100), 500));
$$;

-- A cada minuto: encerra sem taxa o pedido com pagamento que venceu.
--   aguardando pagamento há 20 min (o Pix vale 10; o Pay devolve o que chegar depois)
--   na fila dos motoristas há 15 min sem aceite (a mesma janela de corridas_disponiveis)
create function public.pay_encerrar_vencidos()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform set_config('vmob.audit_reason', 'pedido vencido sem pagamento ou sem motorista', true);
  update public.rides
     set status = 'cancelled', cancelled_by = 'system', cancel_kind = 'cancel',
         cancel_reason = case when status = 'awaiting_payment'
                              then 'sistema: pagamento não confirmado no prazo'
                              else 'sistema: nenhum motorista aceitou' end
   where payment_method is not null
     and ((status = 'awaiting_payment' and requested_at < now() - interval '20 minutes')
          or (status = 'requested' and offered_at < now() - interval '15 minutes'));
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Equipe: tentar de novo os fechamentos com erro, depois de corrigir a causa.
create function public.pay_reenviar_erros()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not private.has_staff_role(array['ops', 'admin']) then
    raise exception 'só ops ou admin reenvia ao VMob Pay' using errcode = 'insufficient_privilege';
  end if;
  update public.pay_outbox set status = 'pendente', attempts = 0, next_try_at = now() where status = 'erro';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Painel: estado da integração.
create function public.painel_integracao_pagamento()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg public.pay_config%rowtype;
  fila jsonb;
  erros jsonb;
begin
  perform private.exigir_equipe();
  select * into cfg from public.pay_config;

  select jsonb_object_agg(s, coalesce(n, 0)) into fila
    from unnest(array['pendente', 'enviando', 'feito', 'erro']) s
    left join (select status, count(*) n from public.pay_outbox
                where created_at > now() - interval '30 days' group by status) t on t.status = s;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'corrida', ride_id, 'operacao', op, 'tentativas', attempts,
           'http', last_status, 'erro', last_error, 'quando', created_at) order by id desc), '[]')
    into erros
    from (select * from public.pay_outbox where status = 'erro' order by id desc limit 20) t;

  return jsonb_build_object(
    'ligada', cfg.enabled, 'pix', cfg.pix_enabled, 'dinheiro', cfg.cash_enabled,
    'atualizada_em', cfg.updated_at,
    'aguardando_pagamento', (select count(*) from public.rides where status = 'awaiting_payment'),
    'fila_30_dias', fila, 'erros', erros,
    'ultimo_aviso', (select max(received_at) from public.pay_webhook_events));
end;
$$;

-- -----------------------------------------------------------------------------
-- Pedido, cancelamento, chegada e no-show
-- -----------------------------------------------------------------------------
drop function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text);

create function public.pedir_corrida(
  p_origem_lat double precision, p_origem_lng double precision, p_origem_label text,
  p_destino_lat double precision, p_destino_lng double precision, p_destino_label text,
  p_km numeric, p_min numeric, p_cidade text,
  p_pagamento text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  agora  timestamptz := clock_timestamp();
  perfil public.profiles;
  cfg    public.pay_config%rowtype;
  forma  text;
  cidade smallint;
  c      record;
  nova   uuid;
begin
  if uid is null then
    raise exception 'entre na sua conta para pedir corrida' using errcode = 'insufficient_privilege';
  end if;

  select * into perfil from public.profiles where id = uid;
  if perfil.full_name is null or perfil.phone is null or perfil.birth_date is null then
    raise exception 'complete seu cadastro (nome, celular e data de nascimento) antes de pedir corrida'
      using errcode = 'check_violation';
  end if;
  if perfil.status in ('suspended', 'blocked') then
    raise exception 'sua conta não pode pedir corridas agora' using errcode = 'insufficient_privilege';
  end if;

  if exists (select 1 from public.rides r
              where r.passenger_id = uid
                and r.status in ('awaiting_payment', 'requested', 'accepted', 'in_progress')) then
    raise exception 'você já tem uma corrida em andamento' using errcode = 'check_violation';
  end if;

  -- Forma de pagamento: só com a integração ligada.
  select * into cfg from public.pay_config;
  if cfg.enabled then
    forma := lower(btrim(coalesce(p_pagamento, '')));
    if forma not in ('pix', 'cash') then
      raise exception 'escolha a forma de pagamento (Pix ou dinheiro)' using errcode = 'check_violation';
    end if;
    if (forma = 'pix' and not cfg.pix_enabled) or (forma = 'cash' and not cfg.cash_enabled) then
      raise exception 'essa forma de pagamento não está disponível agora' using errcode = 'check_violation';
    end if;
    if forma = 'cash' and exists (select 1 from public.pay_flags f
                                   where f.profile_id = uid and f.cash_allowed = false) then
      raise exception 'você tem uma pendência: pague esta corrida por Pix' using errcode = 'check_violation';
    end if;
  end if;

  select ci.id into cidade from public.cities ci where lower(ci.name) = lower(btrim(p_cidade));
  if cidade is null then
    raise exception 'embarque fora das cidades da VMob' using errcode = 'check_violation';
  end if;

  select * into c from private.cotacao(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_km, p_min, agora);

  insert into public.rides (
    passenger_id, city_id, modal, status, payment_method,
    quoted_price_cents, pricing_band, pricing_reason, quoted_at,
    rain, rain_source,
    distance_km, duration_min,
    origin_lat, origin_lng, origin_label, dest_lat, dest_lng, dest_label
  ) values (
    uid, cidade, 'car', case when forma is null then 'requested' else 'awaiting_payment' end, forma,
    c.preco_cents, c.faixa, 'clock', agora,
    c.chuva, c.fonte_chuva,
    round(p_km, 2), round(p_min, 2),
    p_origem_lat, p_origem_lng, left(btrim(p_origem_label), 200),
    p_destino_lat, p_destino_lng, left(btrim(p_destino_label), 200)
  )
  returning id into nova;

  return nova;
end;
$$;

comment on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text, text) is
  'Cria a corrida com preço fechado calculado no servidor. Com o VMob Pay ligado, exige Pix ou dinheiro e a corrida espera o pagamento antes de ir aos motoristas.';

create or replace function public.cancelar_corrida(p_corrida uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r   public.rides;
begin
  select * into r from public.rides where id = p_corrida and passenger_id = uid;
  if not found then
    raise exception 'corrida não encontrada' using errcode = 'no_data_found';
  end if;
  if r.status not in ('awaiting_payment', 'requested', 'accepted') then
    raise exception 'essa corrida não pode mais ser cancelada pelo app' using errcode = 'check_violation';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
  end if;
  perform set_config('vmob.audit_reason', 'cancelada pelo passageiro: ' || btrim(p_motivo), true);
  update public.rides
     set status = 'cancelled', cancelled_by = 'passenger', cancel_kind = 'cancel',
         cancel_reason = 'passageiro: ' || left(btrim(p_motivo), 200)
   where id = p_corrida;
end;
$$;

create or replace function public.cancelar_corrida_motorista(p_corrida uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
  end if;
  perform set_config('vmob.audit_reason', 'cancelada pelo motorista: ' || btrim(p_motivo), true);
  update public.rides
     set status = 'cancelled', cancelled_by = 'driver', cancel_kind = 'cancel',
         cancel_reason = 'motorista: ' || left(btrim(p_motivo), 200)
   where id = p_corrida and driver_id = uid and status = 'accepted';
  if not found then
    raise exception 'só dá para cancelar antes do embarque' using errcode = 'check_violation';
  end if;
  insert into public.shift_events (partner_id, status) values (uid, 'online');
end;
$$;

-- Motorista avisa que chegou ao embarque.
create function public.cheguei_ao_embarque(p_corrida uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  quando timestamptz;
begin
  update public.rides set driver_arrived_at = clock_timestamp()
   where id = p_corrida and driver_id = uid and status = 'accepted' and driver_arrived_at is null
  returning driver_arrived_at into quando;
  if quando is null then
    raise exception 'essa corrida não está aguardando você no embarque' using errcode = 'check_violation';
  end if;
  return quando;
end;
$$;

-- Passageiro não compareceu: com 10 minutos ou mais no local (política, seção 3).
create function public.passageiro_nao_veio(p_corrida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  r   public.rides;
begin
  select * into r from public.rides where id = p_corrida and driver_id = uid for update;
  if not found or r.status <> 'accepted' then
    raise exception 'essa corrida não está aguardando embarque' using errcode = 'check_violation';
  end if;
  if r.driver_arrived_at is null then
    raise exception 'avise antes que chegou ao embarque' using errcode = 'check_violation';
  end if;
  if clock_timestamp() - r.driver_arrived_at < interval '10 minutes' then
    raise exception 'espere 10 minutos no local antes de encerrar' using errcode = 'check_violation';
  end if;
  perform set_config('vmob.audit_reason', 'passageiro não compareceu', true);
  update public.rides
     set status = 'cancelled', cancelled_by = 'driver', cancel_kind = 'no_show',
         cancel_reason = 'motorista: passageiro não compareceu'
   where id = p_corrida;
  insert into public.shift_events (partner_id, status) values (uid, 'online');
end;
$$;

-- -----------------------------------------------------------------------------
-- O que cada app vê
-- -----------------------------------------------------------------------------
create or replace function public.minha_corrida(p_corrida uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r   public.rides;
  motorista jsonb;
  avaliou boolean;
begin
  select * into r from public.rides where id = p_corrida and passenger_id = uid;
  if not found then
    raise exception 'corrida não encontrada' using errcode = 'no_data_found';
  end if;

  if r.driver_id is not null then
    select jsonb_build_object(
             'id',       r.driver_id,
             'nome',     split_part(btrim(p.full_name), ' ', 1),
             'modelo',   a.vehicle_model,
             'cor',      a.vehicle_color,
             'placa',    a.vehicle_plate)
      into motorista
      from public.profiles p
      left join public.driver_applications a on a.partner_id = p.id
     where p.id = r.driver_id;
  end if;

  select exists (select 1 from public.ratings t where t.ride_id = r.id and t.author_id = uid) into avaliou;

  return jsonb_build_object(
    'id',            r.id,
    'status',        r.status,
    'preco_cents',   r.quoted_price_cents,
    'faixa',         r.pricing_band,
    'km',            r.distance_km,
    'min',           r.duration_min,
    'origem',        r.origin_label,
    'destino',       r.dest_label,
    'origem_coord',  case when r.origin_lng is null then null else jsonb_build_array(r.origin_lng, r.origin_lat) end,
    'destino_coord', case when r.dest_lng is null then null else jsonb_build_array(r.dest_lng, r.dest_lat) end,
    'pedida_em',     r.requested_at,
    'aceita_em',     r.accepted_at,
    'chegou_em',     r.driver_arrived_at,
    'iniciada_em',   r.started_at,
    'terminada_em',  r.finished_at,
    'motivo_cancelamento', r.cancel_reason,
    'cancelada_por', r.cancelled_by,
    'pagamento',     r.payment_method,
    'pagamento_status', r.pay_status,
    'motorista',     motorista,
    'avaliou',       avaliou,
    'agora',         clock_timestamp()
  );
end;
$$;

create or replace function public.minha_corrida_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
    from public.rides r
   where r.passenger_id = (select auth.uid())
     and (r.status in ('awaiting_payment', 'requested', 'accepted', 'in_progress')
          or (r.status = 'completed'
              and r.finished_at > now() - interval '24 hours'
              and not exists (select 1 from public.ratings t
                               where t.ride_id = r.id and t.author_id = r.passenger_id)))
   order by r.requested_at desc
   limit 1;
$$;

create or replace function public.minha_corrida_motorista()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  r   public.rides;
  nome text;
begin
  select * into r from public.rides
   where driver_id = uid and status in ('accepted', 'in_progress')
   order by accepted_at desc
   limit 1;
  if not found then
    return null;
  end if;
  select split_part(btrim(p.full_name), ' ', 1) into nome from public.profiles p where p.id = r.passenger_id;
  return jsonb_build_object(
    'id',            r.id,
    'status',        r.status,
    'passageiro',    nome,
    'origem',        r.origin_label,
    'destino',       r.dest_label,
    'origem_coord',  case when r.origin_lng is null then null else jsonb_build_array(r.origin_lng, r.origin_lat) end,
    'destino_coord', case when r.dest_lng is null then null else jsonb_build_array(r.dest_lng, r.dest_lat) end,
    'km',            r.distance_km,
    'min',           r.duration_min,
    'preco_cents',   r.quoted_price_cents,
    'parte_cents',   round(r.quoted_price_cents * 0.75)::integer,
    'pagamento',     r.payment_method,
    'aceita_em',     r.accepted_at,
    'chegou_em',     r.driver_arrived_at,
    'iniciada_em',   r.started_at,
    'agora',         clock_timestamp()
  );
end;
$$;

-- Fila dos motoristas: pela entrada na fila; corrida em dinheiro não vai a
-- motorista com o dinheiro pausado pelo Pay.
create or replace function public.corridas_disponiveis()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  sem_dinheiro boolean;
begin
  if private.status_do_parceiro(uid) <> 'online' then
    return '[]'::jsonb;
  end if;
  select coalesce(f.cash_paused, false) into sem_dinheiro from public.pay_flags f where f.profile_id = uid;
  sem_dinheiro := coalesce(sem_dinheiro, false);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',            r.id,
             'passageiro',    split_part(btrim(pa.full_name), ' ', 1),
             'origem',        r.origin_label,
             'destino',       r.dest_label,
             'km',            r.distance_km,
             'min',           r.duration_min,
             'preco_cents',   r.quoted_price_cents,
             'parte_cents',   round(r.quoted_price_cents * 0.75)::integer,
             'pagamento',     r.payment_method,
             'pedida_em',     r.offered_at)
           order by r.offered_at)
      from public.rides r
      join public.profiles pa on pa.id = r.passenger_id
     where r.status = 'requested'
       and r.offered_at > clock_timestamp() - interval '15 minutes'
       and r.passenger_id <> uid
       and not (sem_dinheiro and r.payment_method = 'cash')
       and private.corrida_ao_alcance(uid, r)
       and not exists (select 1 from public.user_blocks b
                        where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                           or (b.blocker_id = uid and b.blocked_id = r.passenger_id))
  ), '[]'::jsonb);
end;
$$;

create or replace function public.aceitar_corrida(p_corrida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  r   public.rides;
begin
  select * into r from public.rides where id = p_corrida for update;
  if not found or r.status <> 'requested' then
    raise exception 'essa corrida já foi aceita por outro motorista ou cancelada' using errcode = 'check_violation';
  end if;
  if not private.corrida_ao_alcance(uid, r) then
    raise exception 'essa corrida está longe de você' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.user_blocks b
              where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                 or (b.blocker_id = uid and b.blocked_id = r.passenger_id)) then
    raise exception 'essa corrida não está disponível para você' using errcode = 'check_violation';
  end if;
  if r.payment_method = 'cash' and exists (select 1 from public.pay_flags f
                                            where f.profile_id = uid and f.cash_paused) then
    raise exception 'suas corridas em dinheiro estão pausadas pelo VMob Pay' using errcode = 'check_violation';
  end if;

  update public.rides set status = 'accepted', driver_id = uid where id = p_corrida;
  insert into public.shift_events (partner_id, status) values (uid, 'on_ride');
end;
$$;

-- -----------------------------------------------------------------------------
-- Automação: encerrar vencidos a cada minuto. Nos testes (sem pg_cron) não roda.
-- O envio da fila, os avisos e a conferência ficam nas Edge Functions (etapa 2).
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('vmob-pay-vencidos', '* * * * *', 'select public.pay_encerrar_vencidos()');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS, privilégios e auditoria
-- -----------------------------------------------------------------------------
alter table public.pay_config enable row level security;
alter table public.pay_flags enable row level security;
alter table public.pay_webhook_events enable row level security;
alter table public.pay_outbox enable row level security;
revoke all on public.pay_config, public.pay_flags, public.pay_webhook_events, public.pay_outbox
  from anon, authenticated;

-- Equipe lê; só admin liga, desliga e escolhe as formas.
grant select on public.pay_config, public.pay_outbox to authenticated;
grant update (enabled, pix_enabled, cash_enabled) on public.pay_config to authenticated;

create policy pay_config_ler on public.pay_config
  for select to authenticated using ((select private.has_staff_role(array['support', 'ops', 'admin'])));
create policy pay_config_admin on public.pay_config
  for update to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));
create policy pay_outbox_ler on public.pay_outbox
  for select to authenticated using ((select private.has_staff_role(array['support', 'ops', 'admin'])));

create function private.carimbo_config_pay()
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

create trigger pay_config_carimbo
  before update on public.pay_config
  for each row execute function private.carimbo_config_pay();

select audit.enable('public.pay_config');
select audit.enable('public.pay_flags');
select audit.enable('public.pay_webhook_events');
select audit.enable('public.pay_outbox');

revoke all on function private.ride_offered_at() from public;
revoke all on function private.iso_utc(timestamptz) from public;
revoke all on function private.taxas_do_cancelamento(public.rides, timestamptz) from public;
revoke all on function private.fechamento_para_o_pay() from public;
revoke all on function private.pay_aplicar_estado(uuid, jsonb) from public;
revoke all on function private.carimbo_config_pay() from public;

-- Só o robô (service_role).
revoke all on function public.pay_aplicar(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pay_aviso(jsonb) from public, anon, authenticated;
revoke all on function public.pay_motorista_dinheiro(uuid, boolean) from public, anon, authenticated;
revoke all on function public.pay_fila_pegar(integer) from public, anon, authenticated;
revoke all on function public.pay_fila_resultado(bigint, integer, jsonb, text) from public, anon, authenticated;
revoke all on function public.pay_para_conferir(integer) from public, anon, authenticated;
revoke all on function public.pay_encerrar_vencidos() from public, anon, authenticated;
grant execute on function public.pay_aplicar(uuid, jsonb) to service_role;
grant execute on function public.pay_aviso(jsonb) to service_role;
grant execute on function public.pay_motorista_dinheiro(uuid, boolean) to service_role;
grant execute on function public.pay_fila_pegar(integer) to service_role;
grant execute on function public.pay_fila_resultado(bigint, integer, jsonb, text) to service_role;
grant execute on function public.pay_para_conferir(integer) to service_role;
grant execute on function public.pay_encerrar_vencidos() to service_role;

-- Equipe.
revoke all on function public.pay_reenviar_erros() from public, anon;
revoke all on function public.painel_integracao_pagamento() from public, anon;
grant execute on function public.pay_reenviar_erros() to authenticated;
grant execute on function public.painel_integracao_pagamento() to authenticated, service_role;

-- Apps.
revoke all on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text, text) from public, anon;
revoke all on function public.cheguei_ao_embarque(uuid) from public, anon;
revoke all on function public.passageiro_nao_veio(uuid) from public, anon;
grant execute on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text, text) to authenticated;
grant execute on function public.cheguei_ao_embarque(uuid) to authenticated;
grant execute on function public.passageiro_nao_veio(uuid) to authenticated;
