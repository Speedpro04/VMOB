-- =============================================================================
-- VMob | Cadastro do passageiro: data de nascimento e cidade (23/11/2026)
-- Pedido do fundador, para a segurança das corridas e para ajudar em caso de
-- incidente. A finalidade aparece na tela de cadastro e na de privacidade (LGPD).
--   - profiles.birth_date: data de nascimento (o app mostra a idade).
--   - profiles.city_id: cidade onde o passageiro mora; nulo = outra cidade.
--     Para motorista e motociclista, city_id é a cidade de trabalho, controlada
--     pela análise do cadastro: eles não mudam a própria cidade pelo perfil.
--   - Pedir corrida passa a exigir a data de nascimento.
-- =============================================================================

alter table public.profiles
  add column birth_date date
    check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= current_date));

comment on column public.profiles.birth_date is 'Data de nascimento. Segurança das corridas e apoio em incidentes.';

insert into audit.sensitive_columns values
  ('public', 'profiles', 'birth_date', 'LGPD: data de nascimento');

grant update (birth_date, city_id) on public.profiles to authenticated;

-- Parceiro não troca a própria cidade de trabalho pelo perfil: ela vale para a cota.
create function private.perfil_cidade_do_parceiro()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.city_id is distinct from old.city_id
     and old.kind in ('driver', 'motorcyclist')
     and current_user = 'authenticated' then
    raise exception 'a cidade de trabalho do parceiro muda só pela análise do cadastro'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger profiles_cidade_do_parceiro
  before update of city_id on public.profiles
  for each row execute function private.perfil_cidade_do_parceiro();

-- Pedido de corrida: agora exige também a data de nascimento.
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

revoke all on function private.perfil_cidade_do_parceiro() from public;
