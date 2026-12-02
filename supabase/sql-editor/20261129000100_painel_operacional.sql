-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261129000100_painel_operacional.sql com trava:
--   recusa se não for o banco da VMob (sem public.driver_applications, audit.log ou partner_locations)
--   recusa se a migration anterior faltar (tabela public.driver_days_off)
--   recusa se já foi aplicada (tabela public.support_tickets já existe).
-- Roda tudo numa transação: se algo falhar, nada fica pela metade.
-- No fim, um bloco comentado dá à sua conta o papel de equipe (admin).
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.driver_applications') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.partner_locations') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob).';
  end if;
  if to_regclass('public.driver_days_off') is null then
    raise exception 'Falta aplicar antes a migration 20261125000100_folga_escolhida.';
  end if;
  if to_regclass('public.support_tickets') is not null then
    raise exception 'Migration 20261129000100_painel_operacional já aplicada: support_tickets existe.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Painel operacional interno (29/11/2026)
-- Uso só da equipe (support, ops, admin), num app local no computador do
-- fundador. A trava é aqui no banco: sem papel ativo em public.staff, nenhuma
-- tabela ou função abaixo devolve dado.
--
--   - public.ops_incidents         ocorrências de rua lançadas pela equipe
--   - public.support_tickets       atendimento ao passageiro (reclamação, elogio,
--                                  objeto esquecido, cobrança)
--   - public.support_ticket_notes  histórico de providências (só inclusão)
--   - public.painel_pulso()        aba Pulso da rua
--   - public.painel_frota()        aba Motoristas
--   - public.painel_atendimento()  aba Passageiros
--   - public.painel_contexto_da_corrida(uuid)  contexto ao abrir um chamado
--
-- Fica de fora porque o banco não tem o dado: taxa de aceite (não há registro
-- de corrida oferecida e recusada), validade do CRLV e da certidão (só a CNH
-- tem validade gravada) e pico por bairro (o painel agrupa por cidade).
-- O tempo-limite da fila de espera é parâmetro do painel, não regra do PRD.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Ocorrências de rua
-- -----------------------------------------------------------------------------
create table public.ops_incidents (
  id               uuid        primary key default gen_random_uuid(),
  city_id          smallint    not null references public.cities (id),
  driver_id        uuid        references public.profiles (id),
  ride_id          uuid        references public.rides (id),
  category         text        not null
                   check (category in ('bloqueio_via', 'area_risco', 'conflito_embarque', 'falha_app', 'outro')),
  description      text        not null check (length(btrim(description)) between 3 and 1000),
  place            text        check (length(place) <= 200),
  status           text        not null default 'ativo'
                   check (status in ('ativo', 'em_analise', 'resolvido')),
  resolution_notes text        check (length(resolution_notes) <= 1000),
  created_by       uuid        not null default auth.uid() references auth.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  resolved_at      timestamptz
);

comment on table public.ops_incidents is
  'Ocorrências de rua lançadas pela equipe no painel (bloqueio, área de risco, conflito no embarque, falha do app).';

create index ops_incidents_open_idx on public.ops_incidents (city_id, created_at desc)
  where status <> 'resolvido';

-- -----------------------------------------------------------------------------
-- Atendimento ao passageiro
-- -----------------------------------------------------------------------------
create table public.support_tickets (
  id           uuid        primary key default gen_random_uuid(),
  ride_id      uuid        references public.rides (id),
  passenger_id uuid        references public.profiles (id),
  driver_id    uuid        references public.profiles (id),
  city_id      smallint    references public.cities (id),
  kind         text        not null
               check (kind in ('reclamacao', 'elogio', 'objeto_esquecido', 'cobranca')),
  urgency      text        not null default 'media' check (urgency in ('baixa', 'media', 'alta')),
  description  text        not null check (length(btrim(description)) between 3 and 2000),
  status       text        not null default 'novo' check (status in ('novo', 'em_analise', 'resolvido')),
  created_by   uuid        not null default auth.uid() references auth.users (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  constraint support_tickets_who check (ride_id is not null or passenger_id is not null)
);

comment on table public.support_tickets is
  'Chamados de passageiros registrados pela equipe. Reclamação aqui conta como reclamação séria (PRD 8.3).';

create index support_tickets_queue_idx on public.support_tickets (status, created_at desc);
create index support_tickets_driver_idx on public.support_tickets (driver_id, created_at desc)
  where driver_id is not null;

create table public.support_ticket_notes (
  id         bigint      generated always as identity primary key,
  ticket_id  uuid        not null references public.support_tickets (id),
  author_id  uuid        not null default auth.uid() references auth.users (id),
  note       text        not null check (length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index support_ticket_notes_ticket_idx on public.support_ticket_notes (ticket_id, created_at);

create trigger support_ticket_notes_append_only
  before update or delete on public.support_ticket_notes
  for each row execute function private.forbid_mutation();

-- -----------------------------------------------------------------------------
-- Regras de gravação
-- -----------------------------------------------------------------------------
-- Quem registra é sempre quem está logado; a data de solução segue o status.
create function private.painel_carimbo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce((select auth.uid()), new.created_by);
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  if new.status = 'resolvido' and (tg_op = 'INSERT' or old.status <> 'resolvido') then
    new.resolved_at := now();
  elsif new.status <> 'resolvido' then
    new.resolved_at := null;
  end if;
  return new;
end;
$$;

create trigger ops_incidents_carimbo
  before insert or update on public.ops_incidents
  for each row execute function private.painel_carimbo();

-- O chamado ligado a uma corrida herda passageiro, motorista e cidade dela.
create function private.chamado_da_corrida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rides%rowtype;
begin
  if new.ride_id is not null then
    select * into r from public.rides where id = new.ride_id;
    if not found then
      raise exception 'corrida % não existe', new.ride_id using errcode = 'foreign_key_violation';
    end if;
    new.passenger_id := r.passenger_id;
    new.driver_id    := r.driver_id;
    new.city_id      := r.city_id;
  end if;
  return new;
end;
$$;

create trigger support_tickets_corrida
  before insert or update of ride_id on public.support_tickets
  for each row execute function private.chamado_da_corrida();

create trigger support_tickets_carimbo
  before insert or update on public.support_tickets
  for each row execute function private.painel_carimbo();

create function private.nota_do_chamado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.author_id  := coalesce((select auth.uid()), new.author_id);
  new.created_at := now();
  return new;
end;
$$;

create trigger support_ticket_notes_autor
  before insert on public.support_ticket_notes
  for each row execute function private.nota_do_chamado();

-- -----------------------------------------------------------------------------
-- RLS e privilégios: só a equipe lê e grava; ninguém apaga
-- -----------------------------------------------------------------------------
alter table public.ops_incidents        enable row level security;
alter table public.support_tickets      enable row level security;
alter table public.support_ticket_notes enable row level security;

revoke all on public.ops_incidents, public.support_tickets, public.support_ticket_notes
  from anon, authenticated;

grant select on public.ops_incidents, public.support_tickets, public.support_ticket_notes to authenticated;
grant insert (city_id, driver_id, ride_id, category, description, place, status, resolution_notes)
  on public.ops_incidents to authenticated;
grant update (category, description, place, status, resolution_notes) on public.ops_incidents to authenticated;
grant insert (ride_id, passenger_id, driver_id, city_id, kind, urgency, description, status)
  on public.support_tickets to authenticated;
grant update (kind, urgency, status) on public.support_tickets to authenticated;
grant insert (ticket_id, note) on public.support_ticket_notes to authenticated;

create policy ops_incidents_equipe on public.ops_incidents
  for all to authenticated
  using ((select private.has_staff_role(array['support', 'ops', 'admin'])))
  with check ((select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy support_tickets_equipe on public.support_tickets
  for all to authenticated
  using ((select private.has_staff_role(array['support', 'ops', 'admin'])))
  with check ((select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy support_ticket_notes_ler on public.support_ticket_notes
  for select to authenticated
  using ((select private.has_staff_role(array['support', 'ops', 'admin'])));

create policy support_ticket_notes_incluir on public.support_ticket_notes
  for insert to authenticated
  with check ((select private.has_staff_role(array['support', 'ops', 'admin'])));

insert into audit.sensitive_columns values
  ('public', 'ops_incidents',        'description',      'Texto livre pode conter dado pessoal'),
  ('public', 'ops_incidents',        'place',            'LGPD: localização'),
  ('public', 'ops_incidents',        'resolution_notes', 'Texto livre pode conter dado pessoal'),
  ('public', 'support_tickets',      'description',      'Texto livre pode conter dado pessoal'),
  ('public', 'support_ticket_notes', 'note',             'Texto livre pode conter dado pessoal');

select audit.enable('public.ops_incidents');
select audit.enable('public.support_tickets');
select audit.enable('public.support_ticket_notes');

-- -----------------------------------------------------------------------------
-- Leitura do painel
-- -----------------------------------------------------------------------------
create function private.exigir_equipe()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
          or private.has_staff_role(array['support', 'ops', 'admin'])) then
    raise exception 'só a equipe da VMob vê o painel' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- Situação de cada motorista aprovado agora (mesma regra de painel_motoristas):
-- online ou em corrida sem posição há mais de 3 minutos = sem sinal.
create function private.frota_agora(p_agora timestamptz)
returns table (
  id uuid, nome text, city_id smallint, cidade text, situacao text, ultimo_sinal timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.city_id, c.name,
         case
           when j.status in ('online', 'on_ride')
                and (loc.updated_at is null or loc.updated_at < p_agora - interval '3 minutes') then 'sem_sinal'
           when j.status = 'online'  then 'online'
           when j.status = 'on_ride' then 'em_corrida'
           when j.bloqueio in ('folga', 'folga_escolhida') then 'folga'
           when j.bloqueio in ('descanso', 'limite_diario') then 'descanso'
           else 'fora_do_ar'
         end,
         loc.updated_at
    from public.profiles p
    join public.cities c on c.id = p.city_id
    cross join lateral private.jornada_em(p.id, p_agora) j
    left join public.partner_locations loc on loc.partner_id = p.id
   where p.kind = 'driver' and p.status = 'active';
$$;

-- Aba 1: pulso da rua. Cidade nula = todas. Limite da fila em minutos.
create function public.painel_pulso(p_city_id smallint default null, p_limite_min integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora  timestamptz := clock_timestamp();
  inicio timestamptz := ((clock_timestamp() at time zone 'America/Sao_Paulo')::date)::timestamp
                        at time zone 'America/Sao_Paulo';
  limite interval := make_interval(mins => greatest(coalesce(p_limite_min, 5), 1));
  frota  jsonb;
  dia    jsonb;
  fila   jsonb;
  surtos jsonb;
  cidades jsonb;
begin
  perform private.exigir_equipe();

  drop table if exists pg_temp._f;
  create temp table _f on commit drop as
    select * from private.frota_agora(agora) f where p_city_id is null or f.city_id = p_city_id;

  select jsonb_build_object(
           'aprovados',  count(*),
           'ociosos',    count(*) filter (where situacao = 'online'),
           'em_corrida', count(*) filter (where situacao = 'em_corrida'),
           'sem_sinal',  count(*) filter (where situacao = 'sem_sinal'),
           'online',     count(*) filter (where situacao in ('online', 'em_corrida', 'sem_sinal')),
           'folga',      count(*) filter (where situacao = 'folga'),
           'descanso',   count(*) filter (where situacao = 'descanso'))
    into frota from _f;

  select jsonb_build_object(
           'pedidas',      count(*),
           'aguardando',   count(*) filter (where status = 'requested'),
           'andamento',    count(*) filter (where status in ('accepted', 'in_progress')),
           'concluidas',   count(*) filter (where status = 'completed'),
           'canceladas_passageiro', count(*) filter (where status = 'cancelled' and cancel_reason like 'passageiro:%'),
           'canceladas_motorista',  count(*) filter (where status = 'cancelled' and cancel_reason like 'motorista:%'),
           'canceladas_outras',     count(*) filter (where status = 'cancelled'
                                      and cancel_reason not like 'passageiro:%' and cancel_reason not like 'motorista:%'),
           'aceite_medio_seg', round(avg(extract(epoch from accepted_at - requested_at))
                                     filter (where accepted_at is not null)))
    into dia
    from public.rides
   where requested_at >= inicio and (p_city_id is null or city_id = p_city_id);

  -- Pedidos sem motorista (de qualquer dia) que passaram do limite.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'cidade', c.name, 'embarque', r.origin_label,
           'espera_min', floor(extract(epoch from agora - r.requested_at) / 60))
           order by r.requested_at), '[]')
    into fila
    from public.rides r join public.cities c on c.id = r.city_id
   where r.status = 'requested' and r.requested_at < agora - limite
     and (p_city_id is null or r.city_id = p_city_id);

  -- Mais pedidos esperando que motoristas livres na cidade.
  select coalesce(jsonb_agg(x order by x ->> 'cidade'), '[]') into surtos
    from (
      select jsonb_build_object('cidade', c.name, 'aguardando', w.n,
                                'ociosos', (select count(*) from _f where _f.city_id = c.id and situacao = 'online')) x
        from (select city_id, count(*) n from public.rides
               where status = 'requested' and (p_city_id is null or city_id = p_city_id)
               group by city_id) w
        join public.cities c on c.id = w.city_id
       where w.n > (select count(*) from _f where _f.city_id = w.city_id and situacao = 'online')
    ) t;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', name, 'ativa', active) order by name), '[]')
    into cidades from public.cities;

  return jsonb_build_object(
    'agora', agora, 'limite_min', extract(epoch from limite) / 60,
    'cidades', cidades, 'frota', frota, 'hoje', dia,
    'fila_excedida', fila, 'surtos', surtos);
end;
$$;

-- Aba 2: motoristas, cotas e CNH.
create function public.painel_frota(p_city_id smallint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora  timestamptz := clock_timestamp();
  hoje   date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  cotas  jsonb;
  lista  jsonb;
begin
  perform private.exigir_equipe();

  select coalesce(jsonb_agg(jsonb_build_object(
           'cidade', c.name, 'ativa', c.active, 'cota', c.car_quota,
           'ativos', (select count(*) from public.profiles p
                       where p.kind = 'driver' and p.status = 'active' and p.city_id = c.id),
           'em_analise', (select count(*) from public.driver_applications a
                           where a.status = 'submitted' and a.city_id = c.id))
           order by c.name), '[]')
    into cotas
    from public.cities c
   where (p_city_id is null and (c.active or exists (
            select 1 from public.profiles p where p.city_id = c.id and p.kind = 'driver' and p.status = 'active')))
      or c.id = p_city_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', f.id, 'nome', f.nome, 'cidade', f.cidade, 'situacao', f.situacao,
           'ultimo_sinal', f.ultimo_sinal,
           'aceitas_30d', e.aceitas, 'concluidas_30d', e.concluidas, 'canceladas_30d', e.canceladas,
           'nota', (select round(avg(rt.stars)::numeric, 2) from public.ratings rt where rt.target_id = f.id),
           'reclamacoes_30d',
             (select count(*) from public.ratings rt
               where rt.target_id = f.id and rt.created_at > agora - interval '30 days'
                 and rt.tags && array['Motorista grosseiro ou inadequado',
                                      'Condução perigosa ou excesso de velocidade'])
             + (select count(*) from public.support_tickets t
                 where t.driver_id = f.id and t.kind = 'reclamacao' and t.created_at > agora - interval '30 days'),
           'cnh_vence', a.cnh_expires_on,
           'cnh_alerta', case when a.cnh_expires_on is null then null
                              when a.cnh_expires_on < hoje then 'vencida'
                              when a.cnh_expires_on <= hoje + 30 then 'vence_logo' end)
           order by f.cidade, f.nome), '[]')
    into lista
    from private.frota_agora(agora) f
    left join public.driver_applications a on a.partner_id = f.id
    cross join lateral (
      select count(*) filter (where r.accepted_at is not null) aceitas,
             count(*) filter (where r.status = 'completed') concluidas,
             count(*) filter (where r.status = 'cancelled' and r.cancel_reason like 'motorista:%') canceladas
        from public.rides r
       where r.driver_id = f.id and r.requested_at > agora - interval '30 days'
    ) e
   where p_city_id is null or f.city_id = p_city_id;

  return jsonb_build_object('agora', agora, 'cotas', cotas, 'motoristas', lista);
end;
$$;

-- Aba 3: chamados com nomes e a sinalização de reincidência.
create function public.painel_atendimento()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora     timestamptz := clock_timestamp();
  chamados  jsonb;
  reincid   jsonb;
  elogiados jsonb;
begin
  perform private.exigir_equipe();

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'tipo', t.kind, 'urgencia', t.urgency, 'status', t.status,
           'descricao', t.description, 'criado_em', t.created_at, 'resolvido_em', t.resolved_at,
           'corrida', t.ride_id, 'cidade', c.name,
           'passageiro', pp.full_name, 'motorista', pd.full_name, 'motorista_id', t.driver_id,
           'notas', (select count(*) from public.support_ticket_notes n where n.ticket_id = t.id))
           order by (t.status = 'resolvido'),
                    case t.urgency when 'alta' then 0 when 'media' then 1 else 2 end,
                    t.created_at desc), '[]')
    into chamados
    from public.support_tickets t
    left join public.cities c on c.id = t.city_id
    left join public.profiles pp on pp.id = t.passenger_id
    left join public.profiles pd on pd.id = t.driver_id
   where t.status <> 'resolvido' or t.resolved_at > agora - interval '7 days';

  -- PRD 8.3: 3 reclamações sérias em 30 dias levam à advertência.
  select coalesce(jsonb_agg(x order by (x ->> 'reclamacoes')::int desc), '[]') into reincid
    from (
      select jsonb_build_object('motorista_id', p.id, 'nome', p.full_name, 'reclamacoes', s.n) x
        from (
          select target_id id, count(*) n from (
            select rt.target_id from public.ratings rt
             where rt.created_at > agora - interval '30 days'
               and rt.tags && array['Motorista grosseiro ou inadequado',
                                    'Condução perigosa ou excesso de velocidade']
            union all
            select t.driver_id from public.support_tickets t
             where t.kind = 'reclamacao' and t.driver_id is not null
               and t.created_at > agora - interval '30 days'
          ) u group by target_id having count(*) >= 3
        ) s join public.profiles p on p.id = s.id
    ) t;

  select coalesce(jsonb_agg(x order by (x ->> 'elogios')::int desc), '[]') into elogiados
    from (
      select jsonb_build_object('motorista_id', p.id, 'nome', p.full_name, 'elogios', count(*)) x
        from public.support_tickets t join public.profiles p on p.id = t.driver_id
       where t.kind = 'elogio' and t.created_at > agora - interval '30 days'
       group by p.id, p.full_name
       having count(*) >= 2
       order by count(*) desc
       limit 10
    ) t;

  return jsonb_build_object('agora', agora, 'chamados', chamados,
                            'reincidentes', reincid, 'elogiados', elogiados);
end;
$$;

-- Contexto da corrida ao abrir um chamado.
create function public.painel_contexto_da_corrida(p_ride_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r   public.rides%rowtype;
  res jsonb;
begin
  perform private.exigir_equipe();
  select * into r from public.rides where id = p_ride_id;
  if not found then
    raise exception 'corrida não encontrada' using errcode = 'no_data_found';
  end if;

  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'cidade', c.name,
    'embarque', r.origin_label, 'destino', r.dest_label,
    'pedida_em', r.requested_at, 'aceita_em', r.accepted_at,
    'iniciada_em', r.started_at, 'terminada_em', r.finished_at,
    'valor_centavos', r.quoted_price_cents, 'distancia_km', r.distance_km, 'chuva', r.rain,
    'motivo_cancelamento', r.cancel_reason,
    'passageiro', jsonb_build_object('id', pp.id, 'nome', pp.full_name,
       'corridas_30d', (select count(*) from public.rides x
                         where x.passenger_id = pp.id and x.requested_at > now() - interval '30 days'),
       'chamados', (select count(*) from public.support_tickets t where t.passenger_id = pp.id)),
    'motorista', case when pd.id is null then null else jsonb_build_object(
       'id', pd.id, 'nome', pd.full_name,
       'placa', a.vehicle_plate, 'carro', concat_ws(' ', a.vehicle_model, a.vehicle_color),
       'chamados', (select count(*) from public.support_tickets t where t.driver_id = pd.id)) end,
    'recentes', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', x.id, 'status', x.status, 'pedida_em', x.requested_at,
                    'valor_centavos', x.quoted_price_cents) order by x.requested_at desc), '[]')
                   from (select * from public.rides x
                          where x.passenger_id = r.passenger_id and x.id <> r.id
                          order by x.requested_at desc limit 5) x))
    into res
    from public.cities c
    left join public.profiles pp on pp.id = r.passenger_id
    left join public.profiles pd on pd.id = r.driver_id
    left join public.driver_applications a on a.partner_id = r.driver_id
   where c.id = r.city_id;

  return res;
end;
$$;

-- Diz ao app se quem entrou é da equipe, sem expor a lista de papéis.
create function public.sou_da_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_staff_role(array['support', 'ops', 'admin']);
$$;

revoke all on function private.painel_carimbo() from public;
revoke all on function private.chamado_da_corrida() from public;
revoke all on function private.nota_do_chamado() from public;
revoke all on function private.exigir_equipe() from public;
revoke all on function private.frota_agora(timestamptz) from public;

revoke all on function public.painel_pulso(smallint, integer) from public, anon;
revoke all on function public.painel_frota(smallint) from public, anon;
revoke all on function public.painel_atendimento() from public, anon;
revoke all on function public.painel_contexto_da_corrida(uuid) from public, anon;
revoke all on function public.sou_da_equipe() from public, anon;
grant execute on function public.painel_pulso(smallint, integer) to authenticated, service_role;
grant execute on function public.painel_frota(smallint) to authenticated, service_role;
grant execute on function public.painel_atendimento() to authenticated, service_role;
grant execute on function public.painel_contexto_da_corrida(uuid) to authenticated, service_role;
grant execute on function public.sou_da_equipe() to authenticated;

commit;

-- =============================================================================
-- DEPOIS: dar à sua conta acesso ao painel. Troque o e-mail pelo da conta com que
-- você vai entrar no painel, tire os dois traços do começo das linhas e rode.
-- =============================================================================
-- insert into public.staff (user_id, role, granted_by)
-- select id, 'admin', id from auth.users where email = 'SEU_EMAIL_AQUI'
-- on conflict (user_id, role) do update set revoked_at = null;
