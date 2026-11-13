-- =============================================================================
-- VMob | Domínio principal (PRD 12.5 e 12.6)
-- Dinheiro, carteira, split e fundo NÃO entram aqui: ficam no banco do VMob Pay.
-- Regras críticas (teto de motoristas, jornada, preço fechado, transições de
-- status) são impostas no banco, nunca só no app.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Equipe interna e papéis (controle de acesso por função, ISO 27001 5.15/8.2)
-- -----------------------------------------------------------------------------
create table public.staff (
  user_id    uuid        not null references auth.users (id) on delete restrict,
  role       text        not null
             check (role in ('support', 'ops', 'admin', 'auditor', 'dpo')),
  granted_by uuid        references auth.users (id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, role)
);

comment on table public.staff is
  'Papéis da equipe. Revogue preenchendo revoked_at; não apague a linha.';

create function private.has_staff_role(p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
     where s.user_id = (select auth.uid())
       and s.role = any (p_roles)
       and s.revoked_at is null
  );
$$;

-- -----------------------------------------------------------------------------
-- Cidades e limites
-- -----------------------------------------------------------------------------
create table public.cities (
  id         smallint primary key,
  slug       text     not null unique,
  name       text     not null,
  ibge_code  integer  not null unique,
  car_quota  integer  check (car_quota >= 0),
  moto_quota integer  check (moto_quota >= 0),
  active     boolean  not null default false
);

comment on column public.cities.car_quota is
  'Cota de motoristas de carro ativos na cidade. Nulo = só vale o teto geral.';

insert into public.cities (id, slug, name, ibge_code, active) values
  (1, 'jacarei',            'Jacareí',            3524402, false),
  (2, 'sao-jose-dos-campos','São José dos Campos', 3549904, false),
  (3, 'cacapava',           'Caçapava',           3508504, false),
  (4, 'taubate',            'Taubaté',            3554102, true),
  (5, 'pindamonhangaba',    'Pindamonhangaba',    3538006, false),
  (6, 'aparecida',          'Aparecida',          3502507, false),
  (7, 'guaratingueta',      'Guaratinguetá',      3518404, false);

create table public.platform_limits (
  partner_kind text    primary key check (partner_kind in ('driver', 'motorcyclist')),
  max_active   integer not null check (max_active >= 0)
);

insert into public.platform_limits values ('driver', 2000), ('motorcyclist', 500);

-- -----------------------------------------------------------------------------
-- Perfis
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid        primary key references auth.users (id) on delete restrict,
  kind        text        not null default 'passenger'
              check (kind in ('passenger', 'driver', 'motorcyclist', 'store', 'company')),
  status      text        not null default 'pending'
              check (status in ('pending', 'active', 'suspended', 'blocked')),
  city_id     smallint    references public.cities (id),
  full_name   text,
  phone       text,
  cpf         text        check (cpf ~ '^[0-9]{11}$'),
  cnpj_mei    text        check (cnpj_mei ~ '^[0-9]{14}$'),
  approved_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index profiles_city_kind_status_idx on public.profiles (city_id, kind, status);

-- Cria o perfil quando alguém se cadastra no Supabase Auth.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Teto de 2.000 carros e 500 motos, com cota opcional por cidade (PRD 12.5).
create function private.enforce_partner_caps()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cap        integer;
  city_cap   integer;
  total      integer;
  city_total integer;
begin
  if new.status <> 'active' or new.kind not in ('driver', 'motorcyclist') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' and old.kind = new.kind
     and old.city_id is not distinct from new.city_id then
    return new;
  end if;
  if new.city_id is null then
    raise exception 'parceiro ativo precisa de cidade';
  end if;

  -- Serializa só as ativações do mesmo tipo de parceiro.
  perform pg_advisory_xact_lock(hashtext('vmob.partner_cap.' || new.kind));

  select max_active into cap from public.platform_limits where partner_kind = new.kind;
  select case when new.kind = 'driver' then car_quota else moto_quota end
    into city_cap from public.cities where id = new.city_id;

  select count(*) filter (where true),
         count(*) filter (where p.city_id = new.city_id)
    into total, city_total
    from public.profiles p
   where p.kind = new.kind and p.status = 'active' and p.id <> new.id;

  if cap is not null and total >= cap then
    raise exception 'teto de % ativos atingido (%)', new.kind, cap
      using errcode = 'check_violation';
  end if;
  if city_cap is not null and city_total >= city_cap then
    raise exception 'cota de % na cidade % atingida (%)', new.kind, new.city_id, city_cap
      using errcode = 'check_violation';
  end if;

  if new.approved_at is null then
    new.approved_at := now();
  end if;
  return new;
end;
$$;

create trigger profiles_partner_caps
  before insert or update of status, kind, city_id on public.profiles
  for each row execute function private.enforce_partner_caps();

-- -----------------------------------------------------------------------------
-- Jornada: eventos de status com relógio do servidor (PRD 5.4)
-- -----------------------------------------------------------------------------
create table public.shift_events (
  id          bigint      generated always as identity primary key,
  partner_id  uuid        not null references public.profiles (id),
  status      text        not null check (status in ('online', 'on_ride', 'offline')),
  source      text        not null default 'app'
              check (source in ('app', 'system_timeout', 'system_fatigue', 'support')),
  occurred_at timestamptz not null default clock_timestamp()
);

create index shift_events_partner_time_idx on public.shift_events (partner_id, occurred_at desc);

create function private.shift_event_server_clock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.occurred_at := clock_timestamp(); -- o relógio do celular nunca vale
  return new;
end;
$$;

create trigger shift_events_clock
  before insert on public.shift_events
  for each row execute function private.shift_event_server_clock();

create function private.forbid_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%.% é somente inclusão (% recusado)',
    tg_table_schema, tg_table_name, tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger shift_events_append_only
  before update or delete on public.shift_events
  for each row execute function private.forbid_mutation();

-- -----------------------------------------------------------------------------
-- Corridas
-- -----------------------------------------------------------------------------
create table public.rides (
  id               uuid        primary key default gen_random_uuid(),
  passenger_id     uuid        not null references public.profiles (id),
  driver_id        uuid        references public.profiles (id),
  city_id          smallint    not null references public.cities (id),
  modal            text        not null check (modal in ('car', 'moto')),
  status           text        not null default 'requested'
                   check (status in ('requested', 'accepted', 'in_progress', 'completed', 'cancelled')),
  -- Preço fechado: gravado antes da corrida e congelado (PRD 12.5)
  quoted_price_cents integer   check (quoted_price_cents > 0),
  pricing_band     text,
  pricing_reason   text        check (pricing_reason in ('clock', 'demand')),
  demand_level     smallint,
  rain             boolean     not null default false,
  rain_source      text,
  quoted_at        timestamptz,
  distance_km      numeric(7, 2) check (distance_km >= 0),
  duration_min     numeric(7, 2) check (duration_min >= 0),
  stops            smallint    not null default 0 check (stops between 0 and 5),
  wait_min         numeric(6, 2) not null default 0 check (wait_min >= 0),
  payment_method   text        check (payment_method in ('vmob_pay', 'pix', 'card', 'cash')),
  -- Referência ao VMob Pay; o valor financeiro oficial mora lá.
  pay_reference    text,
  pay_status       text,
  cancel_reason    text,
  requested_at     timestamptz not null default now(),
  accepted_at      timestamptz,
  started_at       timestamptz,
  finished_at      timestamptz,
  constraint rides_rain_source check (not rain or rain_source is not null),
  constraint rides_quote_complete check (
    quoted_price_cents is null
    or (pricing_reason is not null and quoted_at is not null and pricing_band is not null)
  ),
  constraint rides_driver_when_accepted check (
    status in ('requested', 'cancelled') or driver_id is not null
  )
);

create index rides_passenger_idx on public.rides (passenger_id, requested_at desc);
create index rides_driver_idx    on public.rides (driver_id, requested_at desc);
create index rides_city_status_idx on public.rides (city_id, status) where status in ('requested', 'accepted', 'in_progress');

create function private.ride_rules()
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
     or new.modal <> old.modal or new.requested_at <> old.requested_at then
    raise exception 'origem da corrida % não pode ser alterada', old.id
      using errcode = 'check_violation';
  end if;

  if new.status <> old.status then
    if not (
         (old.status = 'requested'   and new.status in ('accepted', 'cancelled'))
      or (old.status = 'accepted'    and new.status in ('in_progress', 'cancelled'))
      or (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'transição de status inválida: % -> %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    if new.status = 'accepted'    then new.accepted_at := now(); end if;
    if new.status = 'in_progress' then new.started_at  := now(); end if;
    if new.status in ('completed', 'cancelled') then new.finished_at := now(); end if;
    if new.status = 'cancelled' and new.cancel_reason is null then
      raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
    end if;
  end if;

  if old.driver_id is not null and new.driver_id is distinct from old.driver_id then
    raise exception 'motorista da corrida % já foi definido', old.id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger rides_rules
  before update on public.rides
  for each row execute function private.ride_rules();

create trigger rides_no_delete
  before delete on public.rides
  for each row execute function private.forbid_mutation();

-- -----------------------------------------------------------------------------
-- Avaliações (PRD 8.1)
-- -----------------------------------------------------------------------------
create table public.ratings (
  id         bigint      generated always as identity primary key,
  ride_id    uuid        not null references public.rides (id),
  author_id  uuid        not null references public.profiles (id),
  target_id  uuid        not null references public.profiles (id),
  stars      smallint    not null check (stars between 1 and 5),
  tags       text[]      not null default '{}',
  comment    text        check (length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (ride_id, author_id),
  constraint ratings_low_needs_reason check (stars >= 4 or cardinality(tags) > 0),
  constraint ratings_not_self check (author_id <> target_id)
);

create index ratings_target_idx on public.ratings (target_id, created_at desc);

create trigger ratings_append_only
  before update or delete on public.ratings
  for each row execute function private.forbid_mutation();

-- -----------------------------------------------------------------------------
-- Bloqueio preventivo (PRD 8.2). Tabela em vez de array em profiles: cada
-- bloqueio fica auditável e indexável pelo matching.
-- -----------------------------------------------------------------------------
create table public.user_blocks (
  blocker_id uuid        not null references public.profiles (id),
  blocked_id uuid        not null references public.profiles (id),
  ride_id    uuid        references public.rides (id),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

-- -----------------------------------------------------------------------------
-- RLS e privilégios mínimos. Escrita de negócio (aceitar corrida, mudar status,
-- gravar jornada) é feita pelo backend com service_role, que ignora RLS.
-- O app cliente só lê o que é seu e faz poucas ações diretas.
-- -----------------------------------------------------------------------------
alter table public.staff           enable row level security;
alter table public.cities          enable row level security;
alter table public.platform_limits enable row level security;
alter table public.profiles        enable row level security;
alter table public.shift_events    enable row level security;
alter table public.rides           enable row level security;
alter table public.ratings         enable row level security;
alter table public.user_blocks     enable row level security;

revoke all on public.staff, public.cities, public.platform_limits, public.profiles,
              public.shift_events, public.rides, public.ratings, public.user_blocks
  from anon, authenticated;

grant select on public.cities to anon, authenticated;
grant select on public.profiles, public.shift_events, public.rides,
                public.ratings, public.user_blocks, public.staff to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert (ride_id, author_id, target_id, stars, tags, comment) on public.ratings to authenticated;
grant insert (blocker_id, blocked_id, ride_id), delete on public.user_blocks to authenticated;

revoke execute on function private.has_staff_role(text[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_staff_role(text[]) to authenticated;

create policy cities_read on public.cities
  for select to anon, authenticated using (true);

create policy staff_read on public.staff
  for select to authenticated
  using (user_id = (select auth.uid())
         or (select private.has_staff_role(array['admin', 'auditor'])));

create policy profiles_read on public.profiles
  for select to authenticated
  using (id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin', 'dpo'])));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy shift_events_read on public.shift_events
  for select to authenticated
  using (partner_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy rides_read on public.rides
  for select to authenticated
  using ((select auth.uid()) in (passenger_id, driver_id)
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

-- Quem avalia só vê a própria avaliação, para evitar nota de retaliação.
create policy ratings_read on public.ratings
  for select to authenticated
  using (author_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy ratings_insert on public.ratings
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.rides r
       where r.id = ride_id
         and r.status = 'completed'
         and ((r.passenger_id = author_id and r.driver_id = target_id)
           or (r.driver_id = author_id and r.passenger_id = target_id))
    )
  );

-- Bloqueio silencioso: o bloqueado nunca vê a linha.
create policy user_blocks_own on public.user_blocks
  for select to authenticated
  using (blocker_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy user_blocks_insert on public.user_blocks
  for insert to authenticated
  with check (blocker_id = (select auth.uid()));

create policy user_blocks_delete on public.user_blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Auditoria e mascaramento de dado pessoal
-- -----------------------------------------------------------------------------
insert into audit.sensitive_columns values
  ('public', 'profiles', 'cpf',       'LGPD: documento pessoal'),
  ('public', 'profiles', 'phone',     'LGPD: contato pessoal'),
  ('public', 'profiles', 'full_name', 'LGPD: identificação'),
  ('public', 'ratings',  'comment',   'Texto livre pode conter dado pessoal');

select audit.enable('public.staff', 'user_id');
select audit.enable('public.cities');
select audit.enable('public.platform_limits', 'partner_kind');
select audit.enable('public.profiles');
select audit.enable('public.rides');
select audit.enable('public.ratings');
select audit.enable('public.user_blocks', 'blocker_id');
-- shift_events já é um registro somente inclusão com relógio do servidor.
