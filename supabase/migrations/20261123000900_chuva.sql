-- =============================================================================
-- VMob | Tarifa de chuva automática (PRD 12.4; valores do fundador, 23/11/2026)
-- Com chuva no embarque, o carro sai a R$ 2,00 por km e R$ 0,95 por minuto, de dia
-- e de madrugada, em qualquer distância (faixa 'chuva').
--   - Fonte: Open-Meteo (gratuito, sem chave), tempo atual no centro de cada cidade.
--   - O banco pede a leitura a cada 10 minutos (pg_cron + pg_net) e guarda o
--     resultado em public.city_weather.
--   - "Chovendo" = chuva ou garoa medida agora (precipitação > 0 ou código de
--     tempo de chuva, garoa ou trovoada). Céu nublado ou previsão não contam.
--   - Vale a cidade mais próxima do embarque (até 25 km), com leitura de até 30
--     minutos. Sem leitura recente, o preço é o normal.
--   - A corrida grava rain = true e a fonte, para auditoria de disputas.
-- =============================================================================

-- Centro de cada cidade, para a leitura do clima.
alter table public.cities
  add column center_lat double precision,
  add column center_lng double precision;

update public.cities c set center_lat = v.lat, center_lng = v.lng
  from (values
    ('jacarei',             -23.3053, -45.9658),
    ('sao-jose-dos-campos', -23.1896, -45.8841),
    ('cacapava',            -23.1007, -45.7076),
    ('taubate',             -23.0262, -45.5557),
    ('pindamonhangaba',     -22.9246, -45.4613),
    ('aparecida',           -22.8495, -45.2304),
    ('guaratingueta',       -22.8159, -45.1928)
  ) as v(slug, lat, lng)
 where c.slug = v.slug;

-- Última leitura do clima por cidade.
create table public.city_weather (
  city_id        smallint    primary key references public.cities (id),
  chovendo       boolean     not null,
  precipitacao_mm numeric(6, 2),
  codigo_tempo   integer,
  fonte          text        not null,
  lido_em        timestamptz not null default clock_timestamp()
);

comment on table public.city_weather is
  'Clima atual por cidade, lido do Open-Meteo a cada 10 minutos. Decide a tarifa de chuva.';

alter table public.city_weather enable row level security;
revoke all on public.city_weather from anon, authenticated;
grant select on public.city_weather to anon, authenticated;
create policy city_weather_read on public.city_weather for select to anon, authenticated using (true);

select audit.enable('public.city_weather', 'city_id');

-- Pedidos de leitura em andamento (pg_net responde de forma assíncrona).
create table private.clima_pedidos (
  pedido_id bigint      primary key,
  city_id   smallint    not null references public.cities (id),
  pedido_em timestamptz not null default clock_timestamp()
);

-- Interpreta a resposta do Open-Meteo e guarda a leitura.
create function private.gravar_clima(p_city smallint, p_resposta jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual  jsonb := p_resposta -> 'current';
  chuva  numeric := coalesce((atual ->> 'precipitation')::numeric, 0);
  codigo integer := (atual ->> 'weather_code')::integer;
  chove  boolean;
begin
  if atual is null then
    return;
  end if;
  -- Códigos WMO: 51–67 garoa e chuva, 80–82 pancadas, 95–99 trovoada.
  chove := chuva > 0
        or codigo between 51 and 67
        or codigo between 80 and 82
        or codigo between 95 and 99;
  insert into public.city_weather (city_id, chovendo, precipitacao_mm, codigo_tempo, fonte, lido_em)
  values (p_city, chove, chuva, codigo, 'open-meteo', clock_timestamp())
  on conflict (city_id) do update
    set chovendo = excluded.chovendo, precipitacao_mm = excluded.precipitacao_mm,
        codigo_tempo = excluded.codigo_tempo, fonte = excluded.fonte, lido_em = excluded.lido_em;
end;
$$;

-- Chuva no ponto: cidade mais próxima (até 25 km) com leitura de até 30 minutos.
create function private.chuva_no_ponto(p_lat double precision, p_lng double precision,
                                       out chovendo boolean, out fonte text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  select w.chovendo, w.fonte || ' ' || to_char(w.lido_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI')
    into chovendo, fonte
    from public.cities c
    join public.city_weather w on w.city_id = c.id
   where c.center_lat is not null
     and w.lido_em > clock_timestamp() - interval '30 minutes'
     and private.distancia_reta_km(p_lat, p_lng, c.center_lat, c.center_lng) <= 25
   order by private.distancia_reta_km(p_lat, p_lng, c.center_lat, c.center_lng)
   limit 1;
  chovendo := coalesce(chovendo, false);
  if not chovendo then
    fonte := null;
  end if;
end;
$$;

-- Cotação com chuva. Muda o retorno (chuva e fonte), por isso recria a função.
drop function private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz);

create function private.cotacao(
  p_origem_lat double precision, p_origem_lng double precision,
  p_destino_lat double precision, p_destino_lng double precision,
  p_km numeric, p_min numeric, p_quando timestamptz,
  out faixa text, out km_cents integer, out minuto_cents integer, out preco_cents integer,
  out chuva boolean, out fonte_chuva text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  reta double precision;
  curta_km constant numeric := 3;
  longa_km constant numeric := 15;
begin
  if p_origem_lat is null or p_origem_lng is null or p_destino_lat is null or p_destino_lng is null
     or p_km is null or p_min is null then
    raise exception 'rota incompleta' using errcode = 'check_violation';
  end if;

  reta := private.distancia_reta_km(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng);
  if reta < 0.2 then
    raise exception 'destino muito perto do embarque' using errcode = 'check_violation';
  end if;
  if p_km < reta * 0.95 or p_km > reta * 4 + 3 or p_km > 150 then
    raise exception 'rota inválida para esse embarque e destino' using errcode = 'check_violation';
  end if;
  if p_min < p_km * 0.5 or p_min > p_km * 10 + 30 then
    raise exception 'tempo de rota inválido' using errcode = 'check_violation';
  end if;

  select ch.chovendo, ch.fonte into chuva, fonte_chuva from private.chuva_no_ponto(p_origem_lat, p_origem_lng) ch;

  minuto_cents := 35;
  if chuva then
    faixa := 'chuva';
    km_cents := 200;
    minuto_cents := 95;
  elsif p_km <= curta_km then
    faixa := 'curta';
    km_cents := 200;
  elsif extract(hour from p_quando at time zone 'America/Sao_Paulo') < 5 then
    faixa := 'madrugada';
    km_cents := 190;
  elsif p_km > longa_km then
    faixa := 'longa';
    km_cents := 180;
  else
    faixa := 'padrao';
    km_cents := 170;
  end if;

  preco_cents := round(p_km * km_cents + p_min * minuto_cents)::integer;
end;
$$;

create or replace function public.cotar_corrida(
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
    'chuva',        c.chuva,
    'km',           round(p_km, 1),
    'min',          round(p_min),
    'cotado_em',    agora
  );
end;
$$;

create or replace function public.pedir_corrida(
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
  if perfil.full_name is null or perfil.phone is null or perfil.birth_date is null then
    raise exception 'complete seu cadastro (nome, celular e data de nascimento) antes de pedir corrida'
      using errcode = 'check_violation';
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

  insert into public.rides (
    passenger_id, city_id, modal,
    quoted_price_cents, pricing_band, pricing_reason, quoted_at,
    rain, rain_source,
    distance_km, duration_min,
    origin_lat, origin_lng, origin_label, dest_lat, dest_lng, dest_label
  ) values (
    uid, cidade, 'car',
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

-- -----------------------------------------------------------------------------
-- Automação no Supabase: pede a leitura a cada 10 minutos e grava as respostas.
-- Nos testes locais (sem pg_cron e pg_net) este bloco não roda.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_net;

    create or replace function private.pedir_clima()
    returns integer
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    declare
      c record;
      n integer := 0;
      pedido bigint;
    begin
      for c in select id, center_lat, center_lng from public.cities where active and center_lat is not null loop
        select net.http_get(
          'https://api.open-meteo.com/v1/forecast?latitude=' || c.center_lat || '&longitude=' || c.center_lng
          || '&current=precipitation,weather_code&timezone=America%2FSao_Paulo'
        ) into pedido;
        insert into private.clima_pedidos (pedido_id, city_id) values (pedido, c.id);
        n := n + 1;
      end loop;
      return n;
    end;
    $f$;

    create or replace function private.ler_clima()
    returns integer
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    declare
      r record;
      n integer := 0;
    begin
      for r in
        select p.pedido_id, p.city_id, h.status_code, h.content
          from private.clima_pedidos p
          join net._http_response h on h.id = p.pedido_id
      loop
        if r.status_code = 200 then
          perform private.gravar_clima(r.city_id, r.content::jsonb);
          n := n + 1;
        end if;
        delete from private.clima_pedidos where pedido_id = r.pedido_id;
      end loop;
      -- Pedido sem resposta há mais de 20 minutos é descartado.
      delete from private.clima_pedidos where pedido_em < clock_timestamp() - interval '20 minutes';
      return n;
    end;
    $f$;

    revoke all on function private.pedir_clima() from public;
    revoke all on function private.ler_clima() from public;

    perform cron.schedule('vmob-clima-pedir', '*/10 * * * *', 'select private.pedir_clima()');
    perform cron.schedule('vmob-clima-ler', '* * * * *', 'select private.ler_clima()');
    -- Primeira leitura já na aplicação.
    perform private.pedir_clima();
  end if;
end;
$$;

revoke all on function private.gravar_clima(smallint, jsonb) from public;
revoke all on function private.chuva_no_ponto(double precision, double precision) from public;
revoke all on function private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz) from public;
