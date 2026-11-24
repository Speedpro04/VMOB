-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261124000300_requisitos_do_veiculo.sql com trava:
--   recusa se não for o banco da VMob (sem public.driver_applications, audit.log ou city_weather)
--   recusa se já foi aplicada (coluna vehicle_has_ac já existe).
-- Roda tudo numa transação: se algo falhar, nada fica pela metade.
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.driver_applications') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.city_weather') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob), com as migrations até 20261124000200.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'driver_applications'
                and column_name = 'vehicle_has_ac') then
    raise exception 'Migration 20261124000300_requisitos_do_veiculo já aplicada: vehicle_has_ac existe.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Requisitos do veículo do motorista (fundador, 24/11/2026)
-- O carro precisa ter:
--   - no máximo 15 anos de uso, contados pelo ano do modelo (em 2026, modelo
--     2011 ou mais novo);
--   - ar-condicionado funcionando;
--   - 4 portas.
-- Ar e portas são declarados pelo motorista, como a observação EAR da CNH; a
-- equipe confere pelo CRLV e, se preciso, pede foto na análise.
-- A regra vale no envio para análise e na aprovação: um cadastro enviado antes
-- e analisado depois de virar o ano é barrado se o carro passou de 15 anos.
-- Motoristas já aprovados não são afetados por esta migration; revalidação
-- periódica segue em aberto.
-- =============================================================================

alter table public.driver_applications
  add column vehicle_has_ac     boolean,
  add column vehicle_four_doors boolean;

comment on column public.driver_applications.vehicle_has_ac is
  'Declaração do motorista: o carro tem ar-condicionado funcionando (24/11/2026).';
comment on column public.driver_applications.vehicle_four_doors is
  'Declaração do motorista: o carro tem 4 portas (24/11/2026).';

-- O motorista grava as duas declarações, como os outros campos da ficha.
grant insert (vehicle_has_ac, vehicle_four_doors) on public.driver_applications to authenticated;
grant update (vehicle_has_ac, vehicle_four_doors) on public.driver_applications to authenticated;

-- Idade máxima do veículo em anos, contada pelo ano do modelo.
create function private.idade_maxima_do_veiculo()
returns integer
language sql
immutable
set search_path = ''
as $$ select 15 $$;

-- Trava no envio (draft/rejected -> submitted) e na aprovação (-> approved).
create function private.regras_do_veiculo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ano_minimo integer := extract(year from (now() at time zone 'America/Sao_Paulo'))::integer
                        - private.idade_maxima_do_veiculo();
begin
  if new.status not in ('submitted', 'approved') or new.status is not distinct from old.status then
    return new;
  end if;
  if new.vehicle_year is null or new.vehicle_year < ano_minimo then
    raise exception 'o veículo pode ter no máximo % anos de uso: ano do modelo % ou mais novo',
      private.idade_maxima_do_veiculo(), ano_minimo
      using errcode = 'check_violation';
  end if;
  if new.vehicle_has_ac is not true then
    raise exception 'o veículo precisa ter ar-condicionado funcionando' using errcode = 'check_violation';
  end if;
  if new.vehicle_four_doors is not true then
    raise exception 'o veículo precisa ter 4 portas' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger driver_applications_veiculo
  before update of status on public.driver_applications
  for each row execute function private.regras_do_veiculo();

revoke all on function private.idade_maxima_do_veiculo() from public;
revoke all on function private.regras_do_veiculo() from public;

commit;
