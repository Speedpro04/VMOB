-- Fechamentos que o VMob Pay aceita (verificação do pagamento de 26/12/2026).
--
-- Juntando o código dos dois lados apareceram encerramentos que o Pay recusava, com o Pix do passageiro guardado
-- lá, sem devolução e sem repasse:
--   1. "Passageiro não veio" ia como cancelado pelo motorista e com taxa. O contrato (5.3) não aceita taxa quando o
--      motorista cancela (422 driver_cancel_with_fee). Agora o fechamento vai como encerrado pelo sistema. Em
--      `rides`, quem encerrou continua sendo o motorista.
--   2. Taxa maior que a corrida (422 fee_exceeds_fare). No Pix, a taxa agora para no valor da corrida (contrato
--      5.3). Em dinheiro ela segue inteira: vira pendência, como na política.
--   3. Só 500, 502, 503 e 504 eram tentados de novo. Um 520 ou 546 da borda do Supabase virava erro definitivo. O
--      contrato (seção 9) manda repetir todo 5xx e tempo limite por 24 h.
-- E mais, para o app e o painel:
--   4. A parte do motorista usa o arredondamento do Pay: meio centavo vai para o par.
--   5. O passageiro vê a taxa cobrada, e a pendência não se confunde mais com dinheiro desligado.
--   6. O painel mostra toda corrida encerrada com o pagamento parado, não só o erro da fila.

-- -----------------------------------------------------------------------------
-- 1 e 2. Taxas e corpo do cancelamento
-- -----------------------------------------------------------------------------

-- Corta do fim para o começo: a taxa fixa vem primeiro, a espera entra no que sobrar, e item zerado sai da lista.
create function private.limitar_taxas(p_itens jsonb, p_teto integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'amount_cents', t.cabe) order by t.n), '[]'::jsonb)
    from (
      select i.n,
             i.item ->> 'kind' as kind,
             least((i.item ->> 'amount_cents')::bigint,
                   p_teto - coalesce(sum((i.item ->> 'amount_cents')::bigint)
                                       over (order by i.n rows between unbounded preceding and 1 preceding), 0)
                  )::integer as cabe
        from jsonb_array_elements(p_itens) with ordinality as i(item, n)
    ) t
   where t.cabe > 0;
$$;

revoke all on function private.limitar_taxas(jsonb, integer) from public;

create or replace function private.taxas_do_cancelamento(r public.rides, p_quando timestamptz)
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
  elsif r.accepted_at is not null
     and (r.driver_arrived_at is not null or p_quando - r.accepted_at > gratis_depois) then
    itens := jsonb_build_array(jsonb_build_object('kind', 'cancel_fee', 'amount_cents', taxa));
  end if;

  -- O Pay só tem guardado o valor da corrida: taxa maior que ele é recusada, e o Pix fica preso.
  if r.payment_method = 'pix' then
    itens := private.limitar_taxas(itens, r.quoted_price_cents);
  end if;
  return itens;
end;
$$;

create or replace function private.fechamento_para_o_pay()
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
      -- Não compareceu: quem encerra é o motorista, mas a causa é o passageiro. Para o Pay vai 'system', porque
      -- 'driver' com taxa é recusado.
      'cancelled_by',      case when new.cancel_kind = 'no_show' then 'system' else coalesce(new.cancelled_by, 'system') end,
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

-- -----------------------------------------------------------------------------
-- 3. Fila: o que repete e o que é recusa
-- -----------------------------------------------------------------------------
create or replace function public.pay_fila_resultado(p_fila bigint, p_http integer, p_resposta jsonb default null, p_erro text default null)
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
  elsif p_http is null or p_http in (408, 429) or p_http >= 500 then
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

-- -----------------------------------------------------------------------------
-- 4. Parte do motorista, igual à que o Pay paga
-- -----------------------------------------------------------------------------
create function private.parte_do_motorista(p_cents integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  -- 75% em centavos (PRD 3.1). O empate de meio centavo vai para o par, como no contrato do Pay (seção 8).
  select (p_cents::bigint * 3 / 4
          + case (p_cents::bigint * 3) % 4
              when 3 then 1
              when 2 then (p_cents::bigint * 3 / 4) % 2
              else 0
            end)::integer;
$$;

comment on function private.parte_do_motorista(integer) is
  'Os 75% do motorista para mostrar no app. Quem divide e paga é o VMob Pay, com este mesmo arredondamento.';

revoke all on function private.parte_do_motorista(integer) from public;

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
    'parte_cents',   private.parte_do_motorista(r.quoted_price_cents),
    'pagamento',     r.payment_method,
    'aceita_em',     r.accepted_at,
    'chegou_em',     r.driver_arrived_at,
    'iniciada_em',   r.started_at,
    'agora',         clock_timestamp()
  );
end;
$$;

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
  piloto boolean := private.no_piloto(uid);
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
             'origem_coord',  case when r.origin_lng is null then null else jsonb_build_array(r.origin_lng, r.origin_lat) end,
             'destino_coord', case when r.dest_lng is null then null else jsonb_build_array(r.dest_lng, r.dest_lat) end,
             'km',            r.distance_km,
             'min',           r.duration_min,
             'preco_cents',   r.quoted_price_cents,
             'parte_cents',   private.parte_do_motorista(r.quoted_price_cents),
             'pagamento',     r.payment_method,
             'teste',         r.pricing_reason = 'pilot',
             'pedida_em',     r.offered_at)
           order by r.offered_at)
      from public.rides r
      join public.profiles pa on pa.id = r.passenger_id
     where r.status = 'requested'
       and r.offered_at > clock_timestamp() - interval '15 minutes'
       and r.passenger_id <> uid
       and (r.pricing_reason is distinct from 'pilot' or piloto)
       and not (sem_dinheiro and r.payment_method = 'cash')
       and private.corrida_ao_alcance(uid, r)
       and not exists (select 1 from public.user_blocks b
                        where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                           or (b.blocker_id = uid and b.blocked_id = r.passenger_id))
  ), '[]'::jsonb);
end;
$$;

create or replace function public.meus_ganhos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  agora  timestamptz := clock_timestamp();
  hoje   timestamptz := date_trunc('day', agora at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  semana timestamptz := hoje - interval '6 days';
  h      record;
  s      record;
begin
  if uid is null then
    raise exception 'entre na sua conta para ver os ganhos' using errcode = 'insufficient_privilege';
  end if;

  select count(*)::integer as corridas,
         coalesce(sum(r.quoted_price_cents), 0)::bigint as valor_cents,
         coalesce(sum(private.parte_do_motorista(r.quoted_price_cents)), 0)::bigint as parte_cents into h
    from public.rides r
   where r.driver_id = uid and r.status = 'completed' and r.finished_at >= hoje;

  select count(*)::integer as corridas,
         coalesce(sum(r.quoted_price_cents), 0)::bigint as valor_cents,
         coalesce(sum(private.parte_do_motorista(r.quoted_price_cents)), 0)::bigint as parte_cents into s
    from public.rides r
   where r.driver_id = uid and r.status = 'completed' and r.finished_at >= semana;

  return jsonb_build_object(
    'agora',  agora,
    'hoje',   jsonb_build_object('corridas', h.corridas, 'valor_cents', h.valor_cents, 'parte_cents', h.parte_cents),
    'semana', jsonb_build_object('corridas', s.corridas, 'valor_cents', s.valor_cents, 'parte_cents', s.parte_cents)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. O que o passageiro vê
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
  taxa integer;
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

  -- A taxa que foi ao Pay no encerramento (cancelamento, não comparecimento e espera).
  if r.status = 'cancelled' and r.payment_method is not null then
    select sum((i ->> 'amount_cents')::integer)::integer into taxa
      from public.pay_outbox o, jsonb_array_elements(o.body::jsonb -> 'items') i
     where o.ride_id = r.id and o.op = 'cancel';
  end if;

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
    'taxa_cents',    taxa,
    'motorista',     motorista,
    'avaliou',       avaliou,
    'agora',         clock_timestamp()
  );
end;
$$;

create or replace function public.formas_de_pagamento()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cfg public.pay_config%rowtype;
  vale boolean;
  pendencia boolean;
begin
  if uid is null then
    raise exception 'entre na sua conta' using errcode = 'insufficient_privilege';
  end if;
  select * into cfg from public.pay_config;
  vale := private.pagamento_vale(uid);
  pendencia := exists (select 1 from public.pay_flags f where f.profile_id = uid and f.cash_allowed = false);
  return jsonb_build_object(
    'ativo',     vale,
    'pix',       vale and cfg.pix_enabled,
    'dinheiro',  vale and cfg.cash_enabled and not pendencia,
    'pendencia', vale and pendencia,
    'piloto',    vale and private.no_piloto(uid),
    'preco_de_teste_cents', private.preco_do_piloto(uid));
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. O que a equipe vê
-- -----------------------------------------------------------------------------
create or replace function public.painel_integracao_pagamento()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg public.pay_config%rowtype;
  fila jsonb;
  erros jsonb;
  paradas jsonb;
  total_paradas integer;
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

  -- Encerrada há mais de 10 minutos e o Pay ainda não fechou o dinheiro: devolução ou repasse parado, seja qual for
  -- a causa. O normal é fechar em até 1 minuto.
  select count(*)::integer,
         coalesce(jsonb_agg(jsonb_build_object(
           'corrida', t.id, 'situacao', t.status, 'forma', t.payment_method, 'estado', t.pay_status,
           'encerrada_em', t.finished_at, 'envio', t.envio, 'tentativas', t.attempts,
           'http', t.last_status, 'erro', t.last_error)
           order by t.finished_at desc) filter (where t.n <= 20), '[]')
    into total_paradas, paradas
    from (
      select r.id, r.status, r.payment_method, r.pay_status, r.finished_at,
             o.status as envio, o.attempts, o.last_status, o.last_error,
             row_number() over (order by r.finished_at desc) as n
        from public.rides r
        left join public.pay_outbox o
               on o.ride_id = r.id and o.op = case r.status when 'completed' then 'complete' else 'cancel' end
       where r.status in ('completed', 'cancelled')
         and r.pay_status in ('pending', 'held', 'open')
         and r.finished_at < now() - interval '10 minutes'
    ) t;

  return jsonb_build_object(
    'ligada', cfg.enabled, 'pix', cfg.pix_enabled, 'dinheiro', cfg.cash_enabled,
    'so_piloto', cfg.pilot_only,
    'atualizada_em', cfg.updated_at,
    'aguardando_pagamento', (select count(*) from public.rides where status = 'awaiting_payment'),
    'fila_30_dias', fila, 'erros', erros,
    'paradas', paradas, 'total_paradas', total_paradas,
    'ultimo_aviso', (select max(received_at) from public.pay_webhook_events));
end;
$$;
