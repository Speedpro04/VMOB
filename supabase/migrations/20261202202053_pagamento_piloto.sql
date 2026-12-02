-- =============================================================================
-- Piloto do pagamento pelo VMob Pay (02/12/2026)
--
-- Liga o pagamento só para uma lista de contas (o piloto), com um preço de
-- teste opcional, sem mudar nada para os outros passageiros e motoristas.
-- Serve para os testes de ponta a ponta com dinheiro real (guia do Pay, 12.2)
-- e, depois, para liberar o pagamento aos poucos.
--
--   pay_config.enabled            liga a integração (como antes)
--   pay_config.pilot_only         ligada só para quem está em pay_pilot (padrão: sim)
--   pay_config.pilot_price_cents  preço fixo das corridas do piloto (vazio = preço normal)
--   pay_pilot                     contas do piloto: passageiros e motoristas
--
-- Corrida do piloto com preço de teste fica marcada com pricing_reason = 'pilot'
-- e só aparece para motoristas do piloto. O preço continua sempre do servidor.
-- Sem dado pessoal novo: só ids e horários.
-- =============================================================================

alter table public.pay_config
  add column pilot_only        boolean not null default true,
  add column pilot_price_cents integer check (pilot_price_cents between 1 and 500);

comment on column public.pay_config.pilot_only is
  'Com a integração ligada: true vale só para as contas de pay_pilot; false vale para todos.';
comment on column public.pay_config.pilot_price_cents is
  'Preço fixo das corridas do piloto, para testes com dinheiro real (até R$ 5,00). Vazio: preço normal.';

grant update (pilot_only, pilot_price_cents) on public.pay_config to authenticated;

create table public.pay_pilot (
  profile_id uuid        primary key references public.profiles (id) on delete cascade,
  added_by   uuid        references auth.users (id),
  added_at   timestamptz not null default now()
);

comment on table public.pay_pilot is
  'Contas do piloto do pagamento: passageiros que pagam pelo VMob Pay e motoristas que recebem essas corridas.';

alter table public.pay_pilot enable row level security;
revoke all on public.pay_pilot from anon, authenticated;
grant select, insert, delete on public.pay_pilot to authenticated;

create policy pay_pilot_ler on public.pay_pilot
  for select to authenticated
  using ((select private.has_staff_role(array['support', 'ops', 'admin'])));
create policy pay_pilot_incluir on public.pay_pilot
  for insert to authenticated
  with check ((select private.has_staff_role(array['admin'])));
create policy pay_pilot_tirar on public.pay_pilot
  for delete to authenticated
  using ((select private.has_staff_role(array['admin'])));

create function private.carimbo_pay_pilot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.added_by := coalesce(new.added_by, auth.uid());
  new.added_at := now();
  return new;
end;
$$;

create trigger pay_pilot_carimbo
  before insert on public.pay_pilot
  for each row execute function private.carimbo_pay_pilot();

select audit.enable('public.pay_pilot');

-- Preço de teste marcado na corrida.
alter table public.rides drop constraint rides_pricing_reason_check;
alter table public.rides add constraint rides_pricing_reason_check
  check (pricing_reason in ('clock', 'demand', 'pilot'));

-- -----------------------------------------------------------------------------
-- Quem paga pelo VMob Pay
-- -----------------------------------------------------------------------------
create function private.no_piloto(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pay_pilot where profile_id = p_uid);
$$;

-- O pagamento vale para essa conta agora?
create function private.pagamento_vale(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select c.enabled and (not c.pilot_only or private.no_piloto(p_uid))
    from public.pay_config c;
$$;

-- Preço de teste da conta, ou nulo.
create function private.preco_do_piloto(p_uid uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select c.pilot_price_cents
    from public.pay_config c
   where c.enabled and c.pilot_price_cents is not null and private.no_piloto(p_uid);
$$;

-- O que o app do passageiro precisa saber antes do pedido.
create function public.formas_de_pagamento()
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
begin
  if uid is null then
    raise exception 'entre na sua conta' using errcode = 'insufficient_privilege';
  end if;
  select * into cfg from public.pay_config;
  vale := private.pagamento_vale(uid);
  return jsonb_build_object(
    'ativo',    vale,
    'pix',      vale and cfg.pix_enabled,
    'dinheiro', vale and cfg.cash_enabled
                 and not exists (select 1 from public.pay_flags f where f.profile_id = uid and f.cash_allowed = false),
    'piloto',   vale and private.no_piloto(uid),
    'preco_de_teste_cents', private.preco_do_piloto(uid));
end;
$$;

revoke all on function public.formas_de_pagamento() from public, anon;
grant execute on function public.formas_de_pagamento() to authenticated;
revoke all on function private.no_piloto(uuid), private.pagamento_vale(uuid), private.preco_do_piloto(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Cotação e pedido com o piloto
-- -----------------------------------------------------------------------------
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
  c record;
  teste integer;
begin
  if auth.uid() is null then
    raise exception 'entre na sua conta para ver o valor' using errcode = 'insufficient_privilege';
  end if;
  select * into c from private.cotacao(p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_km, p_min, agora);
  teste := private.preco_do_piloto(auth.uid());
  return jsonb_build_object(
    'preco_cents', coalesce(teste, c.preco_cents), 'faixa', c.faixa, 'km_cents', c.km_cents,
    'minuto_cents', c.minuto_cents, 'chuva', c.chuva,
    'km', round(p_km, 1), 'min', round(p_min), 'cotado_em', agora,
    'teste', teste is not null);
end;
$$;

create or replace function public.pedir_corrida(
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
  teste  integer;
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

  -- Forma de pagamento: só com a integração valendo para esta conta.
  select * into cfg from public.pay_config;
  if private.pagamento_vale(uid) then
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
    teste := private.preco_do_piloto(uid);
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
    coalesce(teste, c.preco_cents), c.faixa, case when teste is null then 'clock' else 'pilot' end, agora,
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
-- Corrida de teste só para motoristas do piloto
-- -----------------------------------------------------------------------------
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
             'km',            r.distance_km,
             'min',           r.duration_min,
             'preco_cents',   r.quoted_price_cents,
             'parte_cents',   round(r.quoted_price_cents * 0.75)::integer,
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
  if r.pricing_reason = 'pilot' and not private.no_piloto(uid) then
    raise exception 'essa corrida não está disponível para você' using errcode = 'check_violation';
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
