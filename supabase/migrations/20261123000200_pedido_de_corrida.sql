-- =============================================================================
-- VMob | Pedido de corrida do passageiro (23/11/2026)
-- PRD 3.4 (tabela), 3.7 (pontos em aberto), 8 (avaliação e bloqueio).
--
--   - A corrida guarda embarque e destino (dado pessoal: localização).
--   - A cotação usa a tabela do PRD 3.4 pela hora do pedido (sugestão do PRD):
--       pico 6h–9h e 17h–20h R$ 1,75/km; madrugada 0h–5h R$ 1,85/km;
--       o resto R$ 1,60/km; minuto R$ 0,35.
--     Ainda NÃO entram: chuva e gatilho de demanda (sem automação de clima e
--     de demanda), tarifa mínima e seguro (em aberto no PRD 3.7).
--   - A distância e o tempo vêm da rota da Mapbox calculada no app. O servidor
--     confere se eles são plausíveis para a distância em linha reta e recusa o
--     que não for. Próximo passo: calcular a rota no servidor.
--   - O preço fica fechado no pedido (regra já imposta em private.ride_rules).
--   - Passageiro só tem uma corrida ativa por vez e precisa de nome e celular.
--   - Cancelamento pelo passageiro exige motivo. A taxa (grátis até 2 min depois
--     do aceite, depois R$ 5,00) é cobrada pelo VMob Pay; aqui só se informa.
-- =============================================================================

alter table public.rides
  add column origin_lat   double precision check (origin_lat between -90 and 90),
  add column origin_lng   double precision check (origin_lng between -180 and 180),
  add column origin_label text check (length(origin_label) <= 200),
  add column dest_lat     double precision check (dest_lat between -90 and 90),
  add column dest_lng     double precision check (dest_lng between -180 and 180),
  add column dest_label   text check (length(dest_label) <= 200);

comment on column public.rides.origin_label is 'Endereço de embarque como o passageiro escolheu.';
comment on column public.rides.dest_label is 'Endereço de destino como o passageiro escolheu.';

insert into audit.sensitive_columns values
  ('public', 'rides', 'origin_lat',   'LGPD: localização'),
  ('public', 'rides', 'origin_lng',   'LGPD: localização'),
  ('public', 'rides', 'origin_label', 'LGPD: endereço'),
  ('public', 'rides', 'dest_lat',     'LGPD: localização'),
  ('public', 'rides', 'dest_lng',     'LGPD: localização'),
  ('public', 'rides', 'dest_label',   'LGPD: endereço');

-- Celular do perfil no mesmo formato da ficha do motorista. Não valida o legado.
alter table public.profiles
  add constraint profiles_phone_e164 check (phone is null or phone ~ '^\+55[1-9]{2}9[0-9]{8}$') not valid;
alter table public.profiles
  add constraint profiles_full_name_len check (full_name is null or length(btrim(full_name)) between 3 and 120) not valid;

create index rides_passenger_active_idx
  on public.rides (passenger_id)
  where status in ('requested', 'accepted', 'in_progress');

-- -----------------------------------------------------------------------------
-- Tabela de preço (PRD 3.4)
-- -----------------------------------------------------------------------------
create function private.faixa_de_horario(p_quando timestamptz, out faixa text, out km_cents integer)
language plpgsql
immutable
set search_path = ''
as $$
declare
  hora integer := extract(hour from p_quando at time zone 'America/Sao_Paulo');
begin
  if hora < 5 then
    faixa := 'madrugada'; km_cents := 185;
  elsif hora between 6 and 8 or hora between 17 and 19 then
    faixa := 'pico'; km_cents := 175;
  else
    faixa := 'fraco'; km_cents := 160;
  end if;
end;
$$;

create function private.distancia_reta_km(p_lat1 double precision, p_lng1 double precision,
                                          p_lat2 double precision, p_lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371 * asin(sqrt(
           power(sin(radians(p_lat2 - p_lat1) / 2), 2)
         + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)));
$$;

-- Cotação: confere a rota e calcula o preço fechado.
create function private.cotacao(
  p_origem_lat double precision, p_origem_lng double precision,
  p_destino_lat double precision, p_destino_lng double precision,
  p_km numeric, p_min numeric, p_quando timestamptz,
  out faixa text, out km_cents integer, out minuto_cents integer, out preco_cents integer
)
language plpgsql
stable
set search_path = ''
as $$
declare
  reta double precision;
begin
  if p_origem_lat is null or p_origem_lng is null or p_destino_lat is null or p_destino_lng is null
     or p_km is null or p_min is null then
    raise exception 'rota incompleta' using errcode = 'check_violation';
  end if;

  reta := private.distancia_reta_km(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng);
  if reta < 0.2 then
    raise exception 'destino muito perto do embarque' using errcode = 'check_violation';
  end if;
  -- A rota pela rua nunca é menor que a linha reta, nem absurdamente maior.
  if p_km < reta * 0.95 or p_km > reta * 4 + 3 or p_km > 150 then
    raise exception 'rota inválida para esse embarque e destino' using errcode = 'check_violation';
  end if;
  -- Entre 120 km/h de média e um trânsito muito lento.
  if p_min < p_km * 0.5 or p_min > p_km * 10 + 30 then
    raise exception 'tempo de rota inválido' using errcode = 'check_violation';
  end if;

  select f.faixa, f.km_cents into faixa, km_cents from private.faixa_de_horario(p_quando) f;
  minuto_cents := 35; -- carro sem chuva (PRD 3.4)
  preco_cents := round(p_km * km_cents + p_min * minuto_cents)::integer;
end;
$$;

-- -----------------------------------------------------------------------------
-- Funções do app do passageiro
-- -----------------------------------------------------------------------------
create function public.cotar_corrida(
  p_origem_lat double precision, p_origem_lng double precision,
  p_destino_lat double precision, p_destino_lng double precision,
  p_km numeric, p_min numeric
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  c     record;
begin
  if auth.uid() is null then
    raise exception 'entre na sua conta para ver o valor' using errcode = 'insufficient_privilege';
  end if;
  select * into c from private.cotacao(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_km, p_min, agora);
  return jsonb_build_object(
    'preco_cents',  c.preco_cents,
    'faixa',        c.faixa,
    'km_cents',     c.km_cents,
    'minuto_cents', c.minuto_cents,
    'km',           round(p_km, 1),
    'min',          round(p_min),
    'cotado_em',    agora
  );
end;
$$;

comment on function public.cotar_corrida(double precision, double precision, double precision, double precision, numeric, numeric) is
  'Valor da corrida pela tabela do PRD 3.4, na hora do pedido. Não grava nada.';

create function public.pedir_corrida(
  p_origem_lat double precision, p_origem_lng double precision, p_origem_label text,
  p_destino_lat double precision, p_destino_lng double precision, p_destino_label text,
  p_km numeric, p_min numeric, p_cidade text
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
  cidade smallint;
  c      record;
  nova   uuid;
begin
  if uid is null then
    raise exception 'entre na sua conta para pedir corrida' using errcode = 'insufficient_privilege';
  end if;

  select * into perfil from public.profiles where id = uid;
  if perfil.full_name is null or perfil.phone is null then
    raise exception 'complete seu cadastro (nome e celular) antes de pedir corrida' using errcode = 'check_violation';
  end if;
  if perfil.status in ('suspended', 'blocked') then
    raise exception 'sua conta não pode pedir corridas agora' using errcode = 'insufficient_privilege';
  end if;

  if exists (select 1 from public.rides r
              where r.passenger_id = uid and r.status in ('requested', 'accepted', 'in_progress')) then
    raise exception 'você já tem uma corrida em andamento' using errcode = 'check_violation';
  end if;

  select ci.id into cidade from public.cities ci where lower(ci.name) = lower(btrim(p_cidade));
  if cidade is null then
    raise exception 'embarque fora das cidades da VMob' using errcode = 'check_violation';
  end if;

  select * into c from private.cotacao(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_km, p_min, agora);

  -- A cidade bloqueada é recusada pelo trigger rides_city_open.
  insert into public.rides (
    passenger_id, city_id, modal,
    quoted_price_cents, pricing_band, pricing_reason, quoted_at,
    distance_km, duration_min,
    origin_lat, origin_lng, origin_label, dest_lat, dest_lng, dest_label
  ) values (
    uid, cidade, 'car',
    c.preco_cents, c.faixa, 'clock', agora,
    round(p_km, 2), round(p_min, 2),
    p_origem_lat, p_origem_lng, left(btrim(p_origem_label), 200),
    p_destino_lat, p_destino_lng, left(btrim(p_destino_label), 200)
  )
  returning id into nova;

  return nova;
end;
$$;

comment on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text) is
  'Cria a corrida com preço fechado calculado no servidor.';

create function public.cancelar_corrida(p_corrida uuid, p_motivo text)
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
  if r.status not in ('requested', 'accepted') then
    raise exception 'essa corrida não pode mais ser cancelada pelo app' using errcode = 'check_violation';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
  end if;
  perform set_config('vmob.audit_reason', 'cancelada pelo passageiro: ' || btrim(p_motivo), true);
  update public.rides set status = 'cancelled', cancel_reason = 'passageiro: ' || left(btrim(p_motivo), 200)
   where id = p_corrida;
end;
$$;

-- O que o passageiro vê da corrida. Do motorista, só o primeiro nome e o veículo.
create function public.minha_corrida(p_corrida uuid)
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
    'iniciada_em',   r.started_at,
    'terminada_em',  r.finished_at,
    'motivo_cancelamento', r.cancel_reason,
    'motorista',     motorista,
    'avaliou',       avaliou,
    'agora',         clock_timestamp()
  );
end;
$$;

-- Corrida em andamento do passageiro, ou a última concluída ainda sem avaliação.
create function public.minha_corrida_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
    from public.rides r
   where r.passenger_id = (select auth.uid())
     and (r.status in ('requested', 'accepted', 'in_progress')
          or (r.status = 'completed'
              and r.finished_at > now() - interval '24 hours'
              and not exists (select 1 from public.ratings t
                               where t.ride_id = r.id and t.author_id = r.passenger_id)))
   order by r.requested_at desc
   limit 1;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.faixa_de_horario(timestamptz) from public;
revoke all on function private.distancia_reta_km(double precision, double precision, double precision, double precision) from public;
revoke all on function private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz) from public;

revoke all on function public.cotar_corrida(double precision, double precision, double precision, double precision, numeric, numeric) from public, anon;
revoke all on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text) from public, anon;
revoke all on function public.cancelar_corrida(uuid, text) from public, anon;
revoke all on function public.minha_corrida(uuid) from public, anon;
revoke all on function public.minha_corrida_atual() from public, anon;

grant execute on function public.cotar_corrida(double precision, double precision, double precision, double precision, numeric, numeric) to authenticated;
grant execute on function public.pedir_corrida(double precision, double precision, text, double precision, double precision, text, numeric, numeric, text) to authenticated;
grant execute on function public.cancelar_corrida(uuid, text) to authenticated;
grant execute on function public.minha_corrida(uuid) to authenticated;
grant execute on function public.minha_corrida_atual() to authenticated;
