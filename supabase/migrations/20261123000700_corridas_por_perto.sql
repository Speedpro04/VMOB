-- =============================================================================
-- VMob | Corridas pela localização do motorista (decisão do fundador, 23/11/2026)
-- O motorista vê e aceita as corridas com embarque perto de onde ele está agora,
-- em qualquer cidade liberada: quem é de Pindamonhangaba e está em Taubaté pega
-- corrida em Taubaté. Muda o PRD 1.4 (antes: só a cidade de cadastro).
--   - Raio: 10 km em linha reta até o embarque (proposta, a calibrar no piloto).
--   - Localização vale por 2 minutos; sem localização recente, vale a cidade
--     de cadastro do motorista, como antes.
--   - A localização do motorista é dado pessoal: tabela própria, só a última
--     posição, auditada com as coordenadas mascaradas.
-- A cota por cidade continua pela cidade de cadastro.
-- =============================================================================

create table public.partner_locations (
  partner_id uuid             primary key references public.profiles (id),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  updated_at timestamptz      not null default clock_timestamp()
);

comment on table public.partner_locations is
  'Última posição do parceiro em operação, para mostrar as corridas por perto. Escrita só por informar_localizacao.';

alter table public.partner_locations enable row level security;
revoke all on public.partner_locations from anon, authenticated;
grant select on public.partner_locations to authenticated;

create policy partner_locations_read on public.partner_locations
  for select to authenticated
  using (partner_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

insert into audit.sensitive_columns values
  ('public', 'partner_locations', 'lat', 'LGPD: localização'),
  ('public', 'partner_locations', 'lng', 'LGPD: localização');

select audit.enable('public.partner_locations', 'partner_id');

-- O app do motorista manda a posição enquanto está online ou em corrida.
create function public.informar_localizacao(p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'localização inválida' using errcode = 'check_violation';
  end if;
  insert into public.partner_locations (partner_id, lat, lng, updated_at)
  values (uid, p_lat, p_lng, clock_timestamp())
  on conflict (partner_id) do update
    set lat = excluded.lat, lng = excluded.lng, updated_at = excluded.updated_at;
end;
$$;

-- A corrida está ao alcance do motorista agora?
create function private.corrida_ao_alcance(p_partner uuid, p_corrida public.rides)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  raio_km constant double precision := 10;
  validade constant interval := interval '2 minutes';
  loc public.partner_locations;
  cidade smallint;
begin
  select * into loc from public.partner_locations
   where partner_id = p_partner and updated_at > clock_timestamp() - validade;
  if found and p_corrida.origin_lat is not null and p_corrida.origin_lng is not null then
    return private.distancia_reta_km(loc.lat, loc.lng, p_corrida.origin_lat, p_corrida.origin_lng) <= raio_km;
  end if;
  -- Sem localização recente: a cidade de cadastro.
  select p.city_id into cidade from public.profiles p where p.id = p_partner;
  return p_corrida.city_id = cidade;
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
begin
  if private.status_do_parceiro(uid) <> 'online' then
    return '[]'::jsonb;
  end if;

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
             'pedida_em',     r.requested_at)
           order by r.requested_at)
      from public.rides r
      join public.profiles pa on pa.id = r.passenger_id
     where r.status = 'requested'
       and r.requested_at > clock_timestamp() - interval '15 minutes'
       and r.passenger_id <> uid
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

  update public.rides set status = 'accepted', driver_id = uid where id = p_corrida;
  insert into public.shift_events (partner_id, status) values (uid, 'on_ride');
end;
$$;

revoke all on function private.corrida_ao_alcance(uuid, public.rides) from public;
revoke all on function public.informar_localizacao(double precision, double precision) from public, anon;
grant execute on function public.informar_localizacao(double precision, double precision) to authenticated;
