-- =============================================================================
-- VMob | Preço por km simplificado (decisão do fundador, 23/11/2026)
-- Madrugada (0h às 5h): R$ 1,90 por km, em qualquer distância.
-- Fora da madrugada: R$ 1,70 por km; com mais de 15 km, a corrida inteira a R$ 1,80.
-- O minuto continua R$ 0,35. O pico (R$ 1,75) do PRD 3.4 deixa de valer;
-- private.faixa_de_horario fica no banco, sem uso.
-- A corrida grava a faixa 'padrao', 'longa' ou 'madrugada' em pricing_band.
-- =============================================================================

create or replace function private.cotacao(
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

  -- Madrugada (0h às 5h, hora do pedido em São Paulo) vale para qualquer distância.
  if extract(hour from p_quando at time zone 'America/Sao_Paulo') < 5 then
    faixa := 'madrugada';
    km_cents := 190;
  elsif p_km > longa_km then
    faixa := 'longa';
    km_cents := 180;
  else
    faixa := 'padrao';
    km_cents := 170;
  end if;

  minuto_cents := 35;
  preco_cents := round(p_km * km_cents + p_min * minuto_cents)::integer;
end;
$$;

revoke all on function private.cotacao(double precision, double precision, double precision, double precision, numeric, numeric, timestamptz) from public;
