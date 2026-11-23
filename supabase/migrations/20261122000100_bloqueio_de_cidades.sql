-- =============================================================================
-- VMob | Bloqueio de cidades (22/11/2026)
-- As sete cidades ficam prontas no sistema. A equipe libera ou bloqueia cada
-- uma por um dispositivo interno; no piloto só Taubaté fica liberada.
-- O bloqueio é imposto no servidor, nunca só no app:
--   - nova corrida em cidade bloqueada é recusada;
--   - parceiro de cidade bloqueada não fica online.
-- Cadastro e aprovação de parceiros continuam valendo em cidade bloqueada,
-- para a frota estar pronta quando a cidade for liberada.
-- =============================================================================

comment on column public.cities.active is
  'Cidade liberada para operar. Falso = bloqueada: sem novas corridas e sem parceiro online. '
  'Mude só por public.set_city_active, que exige papel admin ou ops e grava o motivo na auditoria.';

-- -----------------------------------------------------------------------------
-- Dispositivo interno: libera ou bloqueia uma cidade.
-- Uso (painel administrativo, via RPC):
--   select public.set_city_active(1, true, 'liberação de Jacareí após o piloto');
-- -----------------------------------------------------------------------------
create function public.set_city_active(p_city_id smallint, p_active boolean, p_reason text)
returns public.cities
language plpgsql
security definer
set search_path = ''
as $$
declare
  cidade public.cities;
begin
  if not private.has_staff_role(array['admin', 'ops']) then
    raise exception 'só a equipe com papel admin ou ops pode liberar ou bloquear cidade'
      using errcode = 'insufficient_privilege';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'liberar ou bloquear cidade exige motivo'
      using errcode = 'check_violation';
  end if;

  -- O motivo vai para audit.log junto com quem mudou e quando.
  perform set_config('vmob.audit_reason', btrim(p_reason), true);

  update public.cities set active = p_active where id = p_city_id
  returning * into cidade;

  if not found then
    raise exception 'cidade % não existe', p_city_id using errcode = 'no_data_found';
  end if;
  return cidade;
end;
$$;

comment on function public.set_city_active(smallint, boolean, text) is
  'Dispositivo interno de liberação e bloqueio de cidade. Papel admin ou ops; motivo obrigatório e auditado.';

revoke all on function public.set_city_active(smallint, boolean, text) from public, anon;
grant execute on function public.set_city_active(smallint, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Imposição no servidor
-- -----------------------------------------------------------------------------
create function private.require_city_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cidade_id smallint;
begin
  if tg_table_name = 'rides' then
    cidade_id := new.city_id;
  else
    -- shift_events: só entrar em operação é barrado; ficar offline é sempre permitido.
    if new.status = 'offline' then
      return new;
    end if;
    select p.city_id into cidade_id from public.profiles p where p.id = new.partner_id;
  end if;

  if cidade_id is null or not exists (
       select 1 from public.cities c where c.id = cidade_id and c.active
     ) then
    raise exception 'cidade % está bloqueada para operação', coalesce(cidade_id::text, 'sem cidade')
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger rides_city_open
  before insert on public.rides
  for each row execute function private.require_city_open();

create trigger shift_events_city_open
  before insert on public.shift_events
  for each row execute function private.require_city_open();
