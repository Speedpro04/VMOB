-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261129000200_painel_seguro_e_alertas.sql com trava:
--   recusa se não for o banco da VMob
--   recusa se a migration anterior do painel faltar (public.support_tickets)
--   recusa se já foi aplicada (função public.painel_seguro já existe).
-- Roda tudo numa transação: se algo falhar, nada fica pela metade.
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.driver_applications') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.partner_locations') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob).';
  end if;
  if to_regclass('public.support_tickets') is null then
    raise exception 'Falta aplicar antes a migration 20261129000100_painel_operacional.';
  end if;
  if to_regprocedure('public.painel_seguro(smallint)') is not null then
    raise exception 'Migration 20261129000200_painel_seguro_e_alertas já aplicada.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Painel: abas Seguro, Mapa ao vivo, Qualidade e Saúde do sistema (29/11/2026)
--
--   - Ocorrência de rua ganha a categoria "acidente" (sinistro), que a aba
--     Seguro lista.
--   - public.painel_seguro(): base do seguro por corrida (PRD 3.2: 88i,
--     pay-per-use). Só contagens, km e tempo rodado, nunca valor em reais:
--     o preço do seguro, as coberturas e a integração com a 88i seguem em
--     aberto no PRD.
--   - public.painel_pulso() passa a trazer também chuva por cidade, pedidos
--     por hora de hoje e motoristas perto do limite de 12 h (alertas de 10 h
--     e 11h30 que a jornada já calcula).
--   - public.painel_frota() passa a trazer a fila de cadastros em análise.
-- =============================================================================

alter table public.ops_incidents drop constraint ops_incidents_category_check;
alter table public.ops_incidents add constraint ops_incidents_category_check
  check (category in ('bloqueio_via', 'area_risco', 'conflito_embarque', 'falha_app', 'acidente', 'outro'));

-- A situação de cada motorista agora traz também as horas em 24 h e os alertas da jornada.
drop function private.frota_agora(timestamptz);

create function private.frota_agora(p_agora timestamptz)
returns table (
  id uuid, nome text, city_id smallint, cidade text, situacao text, ultimo_sinal timestamptz,
  segundos_24h integer, alertas text[]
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
         loc.updated_at, j.segundos_24h, j.alertas
    from public.profiles p
    join public.cities c on c.id = p.city_id
    cross join lateral private.jornada_em(p.id, p_agora) j
    left join public.partner_locations loc on loc.partner_id = p.id
   where p.kind = 'driver' and p.status = 'active';
$$;

revoke all on function private.frota_agora(timestamptz) from public;

-- -----------------------------------------------------------------------------
-- Aba 1: pulso da rua (agora com clima, pedidos por hora e jornada)
-- -----------------------------------------------------------------------------
create or replace function public.painel_pulso(p_city_id smallint default null, p_limite_min integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora  timestamptz := clock_timestamp();
  fuso   constant text := 'America/Sao_Paulo';
  inicio timestamptz := ((clock_timestamp() at time zone 'America/Sao_Paulo')::date)::timestamp
                        at time zone 'America/Sao_Paulo';
  limite interval := make_interval(mins => greatest(coalesce(p_limite_min, 5), 1));
  frota   jsonb;
  dia     jsonb;
  fila    jsonb;
  surtos  jsonb;
  cidades jsonb;
  clima   jsonb;
  horas   jsonb;
  jornada jsonb;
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

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'cidade', c.name, 'embarque', r.origin_label,
           'espera_min', floor(extract(epoch from agora - r.requested_at) / 60))
           order by r.requested_at), '[]')
    into fila
    from public.rides r join public.cities c on c.id = r.city_id
   where r.status = 'requested' and r.requested_at < agora - limite
     and (p_city_id is null or r.city_id = p_city_id);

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

  -- Chuva das cidades liberadas. Leitura com mais de 30 min = desatualizada.
  select coalesce(jsonb_agg(jsonb_build_object(
           'cidade', c.name, 'chovendo', w.chovendo, 'chance_pct', w.chance_chuva_pct,
           'mm', w.precipitacao_mm, 'lido_em', w.lido_em,
           'desatualizado', w.lido_em is null or w.lido_em < agora - interval '30 minutes')
           order by c.name), '[]')
    into clima
    from public.cities c left join public.city_weather w on w.city_id = c.id
   where c.active and (p_city_id is null or c.id = p_city_id);

  -- Pedidos de hoje por hora do pedido (horário de São Paulo).
  select coalesce(jsonb_agg(jsonb_build_object('hora', hora, 'pedidos', n, 'concluidas', k) order by hora), '[]')
    into horas
    from (
      select extract(hour from requested_at at time zone fuso)::int hora,
             count(*) n, count(*) filter (where status = 'completed') k
        from public.rides
       where requested_at >= inicio and (p_city_id is null or city_id = p_city_id)
       group by 1
    ) t;

  -- Motoristas trabalhando há 10 h ou mais nas últimas 24 h (o limite é 12 h).
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'nome', nome, 'cidade', cidade, 'situacao', situacao,
           'horas_24h', round(segundos_24h / 3600.0, 1),
           'nivel', case when 'onze_e_meia' = any (alertas) then 'onze_e_meia' else 'dez_horas' end)
           order by segundos_24h desc), '[]')
    into jornada
    from _f
   where alertas && array['dez_horas', 'onze_e_meia'];

  return jsonb_build_object(
    'agora', agora, 'limite_min', extract(epoch from limite) / 60,
    'cidades', cidades, 'frota', frota, 'hoje', dia,
    'fila_excedida', fila, 'surtos', surtos,
    'clima', clima, 'pedidos_por_hora', horas, 'jornada_no_limite', jornada);
end;
$$;

-- -----------------------------------------------------------------------------
-- Aba 2: motoristas (agora com a fila de cadastros em análise)
-- -----------------------------------------------------------------------------
create or replace function public.painel_frota(p_city_id smallint default null)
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
  fila   jsonb;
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

  -- Cadastros enviados esperando a análise da equipe, do mais antigo ao mais novo.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.partner_id, 'nome', a.full_name, 'cidade', c.name,
           'enviado_em', a.submitted_at,
           'dias', floor(extract(epoch from agora - a.submitted_at) / 86400))
           order by a.submitted_at), '[]')
    into fila
    from public.driver_applications a
    left join public.cities c on c.id = a.city_id
   where a.status = 'submitted' and (p_city_id is null or a.city_id = p_city_id);

  return jsonb_build_object('agora', agora, 'cotas', cotas, 'motoristas', lista, 'cadastros', fila);
end;
$$;

-- -----------------------------------------------------------------------------
-- Aba 4: seguro por corrida (PRD 3.2). Base da cobrança, sem valor em reais.
-- -----------------------------------------------------------------------------
create function public.painel_seguro(p_city_id smallint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora   timestamptz := clock_timestamp();
  fuso    constant text := 'America/Sao_Paulo';
  hoje    date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  agora_j jsonb;
  periodos jsonb;
  cidades jsonb;
  por_dia jsonb;
  sinistros jsonb;
begin
  perform private.exigir_equipe();

  select jsonb_build_object(
           'com_passageiro', count(*) filter (where status = 'in_progress'),
           'indo_buscar',    count(*) filter (where status = 'accepted'))
    into agora_j
    from public.rides
   where status in ('accepted', 'in_progress') and (p_city_id is null or city_id = p_city_id);

  -- Corrida com passageiro a bordo = começou (started_at). Conta pela data de início.
  select jsonb_agg(x order by ordem)
    into periodos
    from (
      select p.ordem, jsonb_build_object(
               'periodo', p.nome,
               'iniciadas',   count(r.id),
               'concluidas',  count(r.id) filter (where r.status = 'completed'),
               'interrompidas', count(r.id) filter (where r.status = 'cancelled'),
               'km',          coalesce(round(sum(r.distance_km) filter (where r.status = 'completed'), 1), 0),
               'horas_rodadas', coalesce(round((sum(extract(epoch from r.finished_at - r.started_at))
                                                filter (where r.status = 'completed') / 3600.0)::numeric, 1), 0)) x
        from (values (1, 'hoje',  hoje),
                     (2, '7_dias', hoje - 6),
                     (3, 'mes',   date_trunc('month', hoje)::date)) p(ordem, nome, desde)
        left join public.rides r
          on r.started_at >= (p.desde::timestamp at time zone fuso)
         and (p_city_id is null or r.city_id = p_city_id)
       group by p.ordem, p.nome
    ) t;

  select coalesce(jsonb_agg(jsonb_build_object('cidade', c.name, 'concluidas', t.n, 'km', t.km) order by t.n desc), '[]')
    into cidades
    from (select city_id, count(*) n, coalesce(round(sum(distance_km), 1), 0) km
            from public.rides
           where status = 'completed'
             and started_at >= (date_trunc('month', hoje)::timestamp at time zone fuso)
             and (p_city_id is null or city_id = p_city_id)
           group by city_id) t
    join public.cities c on c.id = t.city_id;

  select coalesce(jsonb_agg(jsonb_build_object('dia', d::date, 'concluidas', coalesce(t.n, 0)) order by d), '[]')
    into por_dia
    from generate_series(hoje - 29, hoje, interval '1 day') d
    left join (select (started_at at time zone fuso)::date dia, count(*) n
                 from public.rides
                where status = 'completed' and started_at >= ((hoje - 29)::timestamp at time zone fuso)
                  and (p_city_id is null or city_id = p_city_id)
                group by 1) t on t.dia = d::date;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'cidade', c.name, 'descricao', i.description, 'local', i.place,
           'status', i.status, 'corrida', i.ride_id, 'criado_em', i.created_at)
           order by i.created_at desc), '[]')
    into sinistros
    from public.ops_incidents i join public.cities c on c.id = i.city_id
   where i.category = 'acidente' and i.created_at > agora - interval '90 days'
     and (p_city_id is null or i.city_id = p_city_id);

  return jsonb_build_object('agora', agora, 'em_curso', agora_j, 'periodos', periodos,
                            'por_cidade_mes', cidades, 'por_dia', por_dia, 'sinistros', sinistros);
end;
$$;

revoke all on function public.painel_seguro(smallint) from public, anon;
grant execute on function public.painel_seguro(smallint) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Aba Mapa ao vivo: motoristas em operação, pedidos esperando e corridas em
-- curso. Posição só de quem está online ou em corrida; nada de histórico.
-- -----------------------------------------------------------------------------
create function public.painel_mapa(p_city_id smallint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  motoristas jsonb;
  pedidos jsonb;
  corridas jsonb;
begin
  perform private.exigir_equipe();

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', f.id, 'nome', f.nome, 'cidade', f.cidade, 'situacao', f.situacao,
           'lat', l.lat, 'lng', l.lng, 'ultimo_sinal', l.updated_at)), '[]')
    into motoristas
    from private.frota_agora(agora) f
    join public.partner_locations l on l.partner_id = f.id
   where f.situacao in ('online', 'em_corrida', 'sem_sinal')
     and (p_city_id is null or f.city_id = p_city_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'cidade', c.name, 'embarque', r.origin_label,
           'lat', r.origin_lat, 'lng', r.origin_lng,
           'espera_min', floor(extract(epoch from agora - r.requested_at) / 60))
           order by r.requested_at), '[]')
    into pedidos
    from public.rides r join public.cities c on c.id = r.city_id
   where r.status = 'requested' and r.origin_lat is not null
     and (p_city_id is null or r.city_id = p_city_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'status', r.status, 'motorista', d.full_name,
           'de', jsonb_build_array(r.origin_lng, r.origin_lat),
           'para', jsonb_build_array(r.dest_lng, r.dest_lat))), '[]')
    into corridas
    from public.rides r left join public.profiles d on d.id = r.driver_id
   where r.status in ('accepted', 'in_progress')
     and r.origin_lat is not null and r.dest_lat is not null
     and (p_city_id is null or r.city_id = p_city_id);

  return jsonb_build_object('agora', agora, 'motoristas', motoristas,
                            'pedidos', pedidos, 'corridas', corridas);
end;
$$;

-- -----------------------------------------------------------------------------
-- Aba Qualidade: avaliações (PRD 8.1) e o degrau de orientação da conduta
-- (PRD 8.3: média abaixo de 4,6).
-- -----------------------------------------------------------------------------
create function public.painel_qualidade(p_city_id smallint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  resumo jsonb;
  estrelas jsonb;
  motivos jsonb;
  cidades jsonb;
  abaixo jsonb;
  melhores jsonb;
begin
  perform private.exigir_equipe();

  -- Avaliação do motorista = feita pelo passageiro da corrida.
  drop table if exists pg_temp._a;
  create temp table _a on commit drop as
    select rt.*, (rt.author_id = r.passenger_id) as do_passageiro, r.city_id
      from public.ratings rt join public.rides r on r.id = rt.ride_id
     where p_city_id is null or r.city_id = p_city_id;

  select jsonb_build_object(
           'media_motoristas_30d', round(avg(stars) filter (where do_passageiro and created_at > agora - interval '30 days'), 2),
           'avaliacoes_motoristas_30d', count(*) filter (where do_passageiro and created_at > agora - interval '30 days'),
           'media_passageiros_30d', round(avg(stars) filter (where not do_passageiro and created_at > agora - interval '30 days'), 2),
           'avaliacoes_passageiros_30d', count(*) filter (where not do_passageiro and created_at > agora - interval '30 days'),
           'media_motoristas_geral', round(avg(stars) filter (where do_passageiro), 2))
    into resumo from _a;

  select jsonb_agg(jsonb_build_object('estrelas', e, 'total',
           (select count(*) from _a where do_passageiro and stars = e and created_at > agora - interval '30 days'))
           order by e desc)
    into estrelas from generate_series(1, 5) e;

  select coalesce(jsonb_agg(jsonb_build_object('motivo', tag, 'total', n) order by n desc), '[]')
    into motivos
    from (select tag, count(*) n from _a, unnest(tags) tag
           where do_passageiro and created_at > agora - interval '30 days'
           group by tag order by count(*) desc limit 8) t;

  select coalesce(jsonb_agg(jsonb_build_object('cidade', c.name, 'media', t.m, 'total', t.n) order by c.name), '[]')
    into cidades
    from (select city_id, round(avg(stars), 2) m, count(*) n from _a
           where do_passageiro and created_at > agora - interval '30 days' group by city_id) t
    join public.cities c on c.id = t.city_id;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.full_name, 'media', t.m, 'total', t.n)
           order by t.m), '[]')
    into abaixo
    from (select target_id, round(avg(stars), 2) m, count(*) n from _a
           where do_passageiro group by target_id having avg(stars) < 4.6) t
    join public.profiles p on p.id = t.target_id;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.full_name, 'media', t.m, 'total', t.n)
           order by t.m desc, t.n desc), '[]')
    into melhores
    from (select target_id, round(avg(stars), 2) m, count(*) n from _a
           where do_passageiro and created_at > agora - interval '30 days'
           group by target_id order by avg(stars) desc, count(*) desc limit 5) t
    join public.profiles p on p.id = t.target_id;

  return jsonb_build_object('agora', agora, 'resumo', resumo, 'estrelas', estrelas, 'motivos', motivos,
                            'por_cidade', cidades, 'abaixo_de_4_6', abaixo, 'destaques', melhores);
end;
$$;

-- -----------------------------------------------------------------------------
-- Aba Saúde do sistema: robôs do banco em dia, LGPD, crescimento e auditoria.
-- Sem dado pessoal: só contagens e datas.
-- -----------------------------------------------------------------------------
create function public.painel_sistema()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  fuso  constant text := 'America/Sao_Paulo';
  hoje  date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  clima jsonb;
  jornada jsonb;
  privacidade jsonb;
  crescimento jsonb;
  auditoria jsonb;
begin
  perform private.exigir_equipe();

  select coalesce(jsonb_agg(jsonb_build_object(
           'cidade', c.name, 'lido_em', w.lido_em,
           'minutos', floor(extract(epoch from agora - w.lido_em) / 60))
           order by c.name), '[]')
    into clima
    from public.cities c left join public.city_weather w on w.city_id = c.id
   where c.active;

  select jsonb_build_object(
           'encerradas_7d', count(*) filter (where source = 'system_fatigue'),
           'pela_equipe_7d', count(*) filter (where source = 'support'),
           'por_tempo_7d', count(*) filter (where source = 'system_timeout'))
    into jornada
    from public.shift_events
   where occurred_at > agora - interval '7 days';

  select jsonb_build_object(
           'abertos', count(*) filter (where status in ('aberto', 'em_andamento')),
           'mais_antigo_dias', floor(extract(epoch from agora - min(created_at)
                                 filter (where status in ('aberto', 'em_andamento'))) / 86400),
           'copias_abertas', count(*) filter (where kind = 'copia' and status in ('aberto', 'em_andamento')),
           'exclusoes_abertas', count(*) filter (where kind = 'exclusao' and status in ('aberto', 'em_andamento')))
    into privacidade
    from public.privacy_requests;

  select jsonb_agg(jsonb_build_object(
           'dia', d::date,
           'passageiros', (select count(*) from public.profiles p
                            where p.kind = 'passenger' and (p.created_at at time zone fuso)::date = d::date),
           'cadastros_motorista', (select count(*) from public.driver_applications a
                                    where (a.submitted_at at time zone fuso)::date = d::date),
           'aprovados', (select count(*) from public.profiles p
                          where p.kind = 'driver' and (p.approved_at at time zone fuso)::date = d::date))
           order by d)
    into crescimento
    from generate_series(hoje - 13, hoje, interval '1 day') d;

  select jsonb_build_object(
           'registros_24h', (select count(*) from audit.log where occurred_at > agora - interval '24 hours'),
           'ultimo_selo', (select max(created_at) from audit.checkpoints),
           'selos_nao_exportados', (select count(*) from audit.checkpoints where exported_at is null))
    into auditoria;

  return jsonb_build_object('agora', agora, 'clima', clima, 'jornada', jornada,
                            'privacidade', privacidade, 'crescimento', crescimento, 'auditoria', auditoria);
end;
$$;

revoke all on function public.painel_mapa(smallint) from public, anon;
revoke all on function public.painel_qualidade(smallint) from public, anon;
revoke all on function public.painel_sistema() from public, anon;
grant execute on function public.painel_mapa(smallint) to authenticated, service_role;
grant execute on function public.painel_qualidade(smallint) to authenticated, service_role;
grant execute on function public.painel_sistema() to authenticated, service_role;

commit;
