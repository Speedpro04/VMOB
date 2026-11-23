-- =============================================================================
-- VMob | Corrida do lado do motorista (23/11/2026)
-- O motorista aprovado fica online, vê as corridas pedidas na cidade dele,
-- aceita uma, inicia no embarque e conclui no destino. Tudo pelo servidor:
--   - Ficar online passa pela jornada (12 h, descanso, folga) e pela cidade
--     liberada, já impostas em shift_events.
--   - Só aparecem corridas da cidade de trabalho do motorista (pareamento pela
--     cidade de origem, PRD 1.4), pedidas há no máximo 15 minutos, e nunca de
--     quem bloqueou ou foi bloqueado (PRD 8.2).
--   - Dois motoristas não aceitam a mesma corrida: o primeiro leva.
--   - Ao aceitar, o motorista fica Em corrida; ao concluir, volta a Online (ou
--     sai do ar, se passou de 12 h: regra de private.impor_jornada).
--   - O motorista vê do passageiro só o primeiro nome.
--   - O valor do motorista (75%, PRD 3.1) aparece como estimativa; o repasse
--     oficial é do VMob Pay.
-- =============================================================================

-- Motorista aprovado e ativo, ou erro.
create function private.exigir_motorista_ativo()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'entre na sua conta' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.profiles p
                  where p.id = uid and p.kind = 'driver' and p.status = 'active') then
    raise exception 'só motorista aprovado pode fazer isso' using errcode = 'insufficient_privilege';
  end if;
  return uid;
end;
$$;

-- Status atual na jornada (offline, online ou on_ride).
create function private.status_do_parceiro(p_partner uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select e.status from public.shift_events e
      where e.partner_id = p_partner
      order by e.occurred_at desc, e.id desc
      limit 1),
    'offline');
$$;

create function public.ficar_online()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  if private.status_do_parceiro(uid) = 'offline' then
    -- A jornada e o bloqueio de cidade são conferidos pelos triggers de shift_events.
    insert into public.shift_events (partner_id, status) values (uid, 'online');
  end if;
  return public.minha_jornada();
end;
$$;

create function public.ficar_offline()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  if private.status_do_parceiro(uid) = 'on_ride' then
    raise exception 'termine a corrida antes de ficar offline' using errcode = 'check_violation';
  end if;
  if private.status_do_parceiro(uid) = 'online' then
    insert into public.shift_events (partner_id, status) values (uid, 'offline');
  end if;
  return public.minha_jornada();
end;
$$;

-- Corridas que o motorista online pode aceitar agora.
create function public.corridas_disponiveis()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid    uuid := private.exigir_motorista_ativo();
  cidade smallint;
begin
  if private.status_do_parceiro(uid) <> 'online' then
    return '[]'::jsonb;
  end if;
  select p.city_id into cidade from public.profiles p where p.id = uid;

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
       and r.city_id = cidade
       and r.requested_at > clock_timestamp() - interval '15 minutes'
       and r.passenger_id <> uid
       and not exists (select 1 from public.user_blocks b
                        where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                           or (b.blocker_id = uid and b.blocked_id = r.passenger_id))
  ), '[]'::jsonb);
end;
$$;

create function public.aceitar_corrida(p_corrida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := private.exigir_motorista_ativo();
  r      public.rides;
  cidade smallint;
begin
  select * into r from public.rides where id = p_corrida for update;
  if not found or r.status <> 'requested' then
    raise exception 'essa corrida já foi aceita por outro motorista ou cancelada' using errcode = 'check_violation';
  end if;
  select p.city_id into cidade from public.profiles p where p.id = uid;
  if r.city_id is distinct from cidade then
    raise exception 'essa corrida é de outra cidade' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.user_blocks b
              where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                 or (b.blocker_id = uid and b.blocked_id = r.passenger_id)) then
    raise exception 'essa corrida não está disponível para você' using errcode = 'check_violation';
  end if;

  -- O trigger rides_jornada confere se o motorista está online e liberado.
  update public.rides set status = 'accepted', driver_id = uid where id = p_corrida;
  insert into public.shift_events (partner_id, status) values (uid, 'on_ride');
end;
$$;

create function public.iniciar_corrida(p_corrida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  update public.rides set status = 'in_progress'
   where id = p_corrida and driver_id = uid and status = 'accepted';
  if not found then
    raise exception 'essa corrida não está aguardando embarque' using errcode = 'check_violation';
  end if;
end;
$$;

create function public.concluir_corrida(p_corrida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  update public.rides set status = 'completed'
   where id = p_corrida and driver_id = uid and status = 'in_progress';
  if not found then
    raise exception 'essa corrida não está em andamento' using errcode = 'check_violation';
  end if;
  -- Volta a Online; se passou de 12 h, o trigger da jornada tira do ar.
  insert into public.shift_events (partner_id, status) values (uid, 'online');
end;
$$;

-- Cancelamento pelo motorista antes do embarque: o passageiro recebe tudo de volta
-- (política de 13/11/2026, cobrada pelo VMob Pay).
create function public.cancelar_corrida_motorista(p_corrida uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'cancelamento exige motivo' using errcode = 'check_violation';
  end if;
  perform set_config('vmob.audit_reason', 'cancelada pelo motorista: ' || btrim(p_motivo), true);
  update public.rides set status = 'cancelled', cancel_reason = 'motorista: ' || left(btrim(p_motivo), 200)
   where id = p_corrida and driver_id = uid and status = 'accepted';
  if not found then
    raise exception 'só dá para cancelar antes do embarque' using errcode = 'check_violation';
  end if;
  insert into public.shift_events (partner_id, status) values (uid, 'online');
end;
$$;

-- Corrida em andamento do motorista (aceita ou em corrida), ou nulo.
create function public.minha_corrida_motorista()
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
    'parte_cents',   round(r.quoted_price_cents * 0.75)::integer,
    'aceita_em',     r.accepted_at,
    'iniciada_em',   r.started_at,
    'agora',         clock_timestamp()
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.exigir_motorista_ativo() from public;
revoke all on function private.status_do_parceiro(uuid) from public;

revoke all on function public.ficar_online() from public, anon;
revoke all on function public.ficar_offline() from public, anon;
revoke all on function public.corridas_disponiveis() from public, anon;
revoke all on function public.aceitar_corrida(uuid) from public, anon;
revoke all on function public.iniciar_corrida(uuid) from public, anon;
revoke all on function public.concluir_corrida(uuid) from public, anon;
revoke all on function public.cancelar_corrida_motorista(uuid, text) from public, anon;
revoke all on function public.minha_corrida_motorista() from public, anon;

grant execute on function public.ficar_online() to authenticated;
grant execute on function public.ficar_offline() to authenticated;
grant execute on function public.corridas_disponiveis() to authenticated;
grant execute on function public.aceitar_corrida(uuid) to authenticated;
grant execute on function public.iniciar_corrida(uuid) to authenticated;
grant execute on function public.concluir_corrida(uuid) to authenticated;
grant execute on function public.cancelar_corrida_motorista(uuid, text) to authenticated;
grant execute on function public.minha_corrida_motorista() to authenticated;
