-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261124000200_chuva_ajuste.sql com trava:
--   recusa se não for o banco da VMob (sem public.rides, audit.log ou city_weather)
--   recusa se já foi aplicada (o minuto da chuva já é R$ 0,70).
-- Roda tudo numa transação: se algo falhar, nada fica pela metade.
-- =============================================================================
begin;

do $$
declare
  corpo text;
begin
  if to_regclass('public.rides') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.city_weather') is null
     or to_regprocedure('private.gravar_clima(smallint, jsonb)') is null
     or to_regprocedure('private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz)') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob), com as migrations até 20261124000100.';
  end if;
  select p.prosrc into corpo from pg_proc p
   where p.oid = 'private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz)'::regprocedure;
  if corpo like '%minuto_cents := 70;%'
     or exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'city_weather'
                   and column_name = 'chance_chuva_pct') then
    raise exception 'Migration 20261124000200_chuva_ajuste já aplicada: o minuto da chuva já é R$ 0,70.';
  end if;
  if corpo not like '%minuto_cents := 95;%' then
    raise exception 'private.cotacao não está na versão esperada (20261123000900). Nada foi alterado.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Ajuste da tarifa de chuva (fundador, 24/11/2026)
-- Uma corrida de 18,3 km e 33 min em Pindamonhangaba saiu R$ 67,95 com tarifa
-- de chuva, num dia em que não chovia lá. O Open-Meteo é um modelo: marcava
-- garoa de 0,1 mm, e qualquer 0,1 mm ligava a chuva. Mudanças:
--   1. Só é chuva com chance de chuva de 75% ou mais E 0,5 mm ou mais nos 15
--      minutos da leitura (cerca de 2 mm/h). A chance passa a ser lida e
--      guardada em city_weather.chance_chuva_pct.
--   2. Com chuva, o carro sai a R$ 2,00 por km (sem mudança) e R$ 0,70 por
--      minuto (era R$ 0,95). A corrida acima, com chuva, sai R$ 59,70.
-- As leituras atuais não têm a chance: ficam sem chuva até a próxima leitura
-- (até 10 minutos). As outras faixas não mudam.
-- =============================================================================

alter table public.city_weather
  add column chance_chuva_pct smallint check (chance_chuva_pct between 0 and 100);

comment on column public.city_weather.chance_chuva_pct is
  'Chance de chuva (%) do Open-Meteo na leitura. Chuva = 75% ou mais e 0,5 mm ou mais.';

create or replace function private.gravar_clima(p_city smallint, p_resposta jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual  jsonb := p_resposta -> 'current';
  chuva  numeric := coalesce((atual ->> 'precipitation')::numeric, 0);
  codigo integer := (atual ->> 'weather_code')::integer;
  chance smallint := (atual ->> 'precipitation_probability')::smallint;
  chove  boolean;
begin
  if atual is null then
    return;
  end if;
  -- Chuva de verdade: chance de chuva de 75% ou mais E 0,5 mm ou mais nos 15
  -- minutos da leitura (cerca de 2 mm/h). As duas precisam concordar: o modelo
  -- marca garoa de 0,1 a 0,2 mm e chance alta com a rua seca. Sem a chance na
  -- resposta, não é chuva. O código de tempo fica guardado, mas não decide.
  chove := coalesce(chance >= 75, false) and chuva >= 0.5;
  insert into public.city_weather (city_id, chovendo, precipitacao_mm, chance_chuva_pct, codigo_tempo, fonte, lido_em)
  values (p_city, chove, chuva, chance, codigo, 'open-meteo', clock_timestamp())
  on conflict (city_id) do update
    set chovendo = excluded.chovendo, precipitacao_mm = excluded.precipitacao_mm,
        chance_chuva_pct = excluded.chance_chuva_pct,
        codigo_tempo = excluded.codigo_tempo, fonte = excluded.fonte, lido_em = excluded.lido_em;
end;
$$;

create or replace function private.cotacao(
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
    minuto_cents := 70;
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

-- -----------------------------------------------------------------------------
-- A leitura passa a pedir também a chance de chuva.
-- Nos testes locais (sem pg_cron e pg_net) este bloco não roda.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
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
          || '&current=precipitation,precipitation_probability,weather_code&timezone=America%2FSao_Paulo'
        ) into pedido;
        insert into private.clima_pedidos (pedido_id, city_id) values (pedido, c.id);
        n := n + 1;
      end loop;
      return n;
    end;
    $f$;

    revoke all on function private.pedir_clima() from public;
  end if;
end;
$$;


-- Leituras antigas não têm a chance de chuva: deixam de contar como chuva.
update public.city_weather set chovendo = false where chovendo;

commit;
