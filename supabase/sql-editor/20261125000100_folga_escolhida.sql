-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261125000100_folga_escolhida.sql com trava:
--   recusa se não for o banco da VMob (sem public.driver_applications, audit.log ou partner_locations)
--   recusa se a migration anterior faltar (coluna vehicle_has_ac)
--   recusa se já foi aplicada (tabela public.driver_days_off já existe).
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
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'driver_applications'
                    and column_name = 'vehicle_has_ac') then
    raise exception 'Falta aplicar antes a migration 20261124000300_requisitos_do_veiculo.';
  end if;
  if to_regclass('public.driver_days_off') is not null then
    raise exception 'Migration 20261125000100_folga_escolhida já aplicada: driver_days_off existe.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Folga escolhida pelo motorista e motoristas online no painel (25/11/2026)
-- Decisões do fundador em 25/11/2026:
--   - A semana vai de segunda a domingo (fuso de São Paulo).
--   - O motorista escolhe um dia de folga por semana até segunda às 18h. Depois
--     desse horário, quem não escolheu fica com terça ou quarta, o que tiver
--     mais vaga na cidade dele.
--   - Mínimo de 30% dos motoristas aprovados da cidade trabalhando em cada dia,
--     arredondado para cima. Quando o dia lota, ele some das opções.
--     Pelo menos 1 motorista pode folgar em qualquer dia, para a folga nunca
--     ficar impossível numa cidade com poucos motoristas.
--   - A escolha vale para a semana cujo prazo vem a seguir: na segunda antes das
--     18h, para a semana que começou hoje (de terça a domingo); depois, para a
--     semana seguinte (de segunda a domingo). Só dá para escolher dia que ainda
--     não chegou, e dá para trocar até o prazo.
--   - No dia de folga, das 0h às 24h, o "Ficar online" trava. Quem estiver em
--     corrida termina a corrida e sai do ar; quem estiver online e livre sai do
--     ar pela tarefa de cada minuto.
--   - A folga depois de 6 dias seguidos (20261123000100) continua valendo.
--   - Para o painel, motorista com status online ou em corrida sem mandar
--     posição há mais de 3 minutos conta como "sem sinal".
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Semana e prazo
-- -----------------------------------------------------------------------------
create function private.inicio_da_semana(p_dia date)
returns date
language sql
immutable
set search_path = ''
as $$
  select p_dia - (extract(isodow from p_dia)::integer - 1);
$$;

-- Prazo de escolha da folga de uma semana: a própria segunda às 18h.
create function private.prazo_da_folga(p_semana date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_semana + time '18:00') at time zone 'America/Sao_Paulo';
$$;

-- Semana cuja folga está aberta para escolha num instante.
create function private.semana_da_escolha(p_agora timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select case
           when p_agora < private.prazo_da_folga(s) then s
           else s + 7
         end
    from (select private.inicio_da_semana((p_agora at time zone 'America/Sao_Paulo')::date) as s) x;
$$;

-- -----------------------------------------------------------------------------
-- Tabela da folga
-- -----------------------------------------------------------------------------
create table public.driver_days_off (
  partner_id uuid        not null references public.profiles (id),
  week_start date        not null check (extract(isodow from week_start) = 1),
  day_off    date        not null,
  city_id    smallint    not null references public.cities (id),
  chosen_by  text        not null check (chosen_by in ('driver', 'system')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (partner_id, week_start),
  constraint driver_days_off_in_week check (day_off between week_start and week_start + 6)
);

comment on table public.driver_days_off is
  'Dia de folga de cada motorista por semana (segunda a domingo). Escrita só por escolher_folga e distribuir_folgas.';

create index driver_days_off_city_day_idx on public.driver_days_off (city_id, day_off);

alter table public.driver_days_off enable row level security;
revoke all on public.driver_days_off from anon, authenticated;
grant select on public.driver_days_off to authenticated;

create policy driver_days_off_read on public.driver_days_off
  for select to authenticated
  using (partner_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin'])));

-- Só identificadores e datas: nenhuma coluna com dado pessoal a mascarar.
select audit.enable('public.driver_days_off', 'partner_id');

-- -----------------------------------------------------------------------------
-- Vagas de folga num dia, por cidade
-- -----------------------------------------------------------------------------
create function private.vagas_de_folga(p_cidade smallint, p_dia date, p_ignorar uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with n as (
    select count(*)::integer as total
      from public.profiles p
     where p.kind = 'driver' and p.status = 'active' and p.city_id = p_cidade
  ), usadas as (
    select count(*)::integer as n
      from public.driver_days_off f
     where f.city_id = p_cidade and f.day_off = p_dia
       and f.partner_id is distinct from p_ignorar
  )
  -- Mínimo de 30% trabalhando, arredondado para cima; pelo menos 1 folga por dia.
  select greatest(1, n.total - ceil(n.total * 0.30)::integer) - usadas.n
    from n, usadas;
$$;

-- -----------------------------------------------------------------------------
-- O motorista escolhe (ou troca) a folga da semana aberta
-- -----------------------------------------------------------------------------
create function public.escolher_folga(p_dia date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := private.exigir_motorista_ativo();
  agora  timestamptz := clock_timestamp();
  hoje   date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  semana date := private.semana_da_escolha(clock_timestamp());
  cidade smallint;
begin
  select p.city_id into cidade from public.profiles p where p.id = uid;
  if cidade is null then
    raise exception 'cadastro sem cidade' using errcode = 'check_violation';
  end if;
  if p_dia is null or p_dia not between semana and semana + 6 then
    raise exception 'folga: escolha um dia da semana de % a %',
      to_char(semana, 'DD/MM'), to_char(semana + 6, 'DD/MM') using errcode = 'check_violation';
  end if;
  if p_dia <= hoje then
    raise exception 'folga: escolha um dia que ainda não chegou' using errcode = 'check_violation';
  end if;

  -- Uma escolha por vez em cada cidade e semana: duas pessoas não pegam a última vaga.
  perform pg_advisory_xact_lock(hashtext('folga:' || cidade || ':' || semana));

  if private.vagas_de_folga(cidade, p_dia, uid) <= 0 then
    raise exception 'folga: esse dia já está cheio na sua cidade, escolha outro' using errcode = 'check_violation';
  end if;

  insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
  values (uid, semana, p_dia, cidade, 'driver')
  on conflict (partner_id, week_start) do update
    set day_off = excluded.day_off, city_id = excluded.city_id,
        chosen_by = 'driver', updated_at = agora
    where public.driver_days_off.day_off is distinct from excluded.day_off;

  return public.minha_semana();
end;
$$;

comment on function public.escolher_folga(date) is
  'O motorista escolhe ou troca a folga da semana aberta, até segunda às 18h (fundador, 25/11/2026).';

-- -----------------------------------------------------------------------------
-- Quem não escolheu até segunda às 18h fica com terça ou quarta
-- -----------------------------------------------------------------------------
create function private.distribuir_folgas(p_semana date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n      integer := 0;
  r      record;
  dia    date;
  vagas3 integer;
  vagas4 integer;
begin
  for r in
    select p.id, p.city_id
      from public.profiles p
     where p.kind = 'driver' and p.status = 'active' and p.city_id is not null
       and not exists (select 1 from public.driver_days_off f
                        where f.partner_id = p.id and f.week_start = p_semana)
     order by p.approved_at nulls last, p.id
  loop
    perform pg_advisory_xact_lock(hashtext('folga:' || r.city_id || ':' || p_semana));
    vagas3 := private.vagas_de_folga(r.city_id, p_semana + 1);
    vagas4 := private.vagas_de_folga(r.city_id, p_semana + 2);
    if vagas3 > 0 or vagas4 > 0 then
      dia := case when vagas4 > vagas3 then p_semana + 2 else p_semana + 1 end;
    else
      -- Terça e quarta cheias: o primeiro dia com vaga até domingo.
      select p_semana + i into dia
        from generate_series(3, 6) i
       where private.vagas_de_folga(r.city_id, p_semana + i) > 0
       order by i
       limit 1;
      -- Sem vaga em nenhum dia: a folga vale mais que o mínimo.
      dia := coalesce(dia, p_semana + 1);
    end if;
    insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
    values (r.id, p_semana, dia, r.city_id, 'system');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Jornada: a mesma de 20261123000100, mais a folga escolhida
-- -----------------------------------------------------------------------------
create or replace function private.jornada_em(
  p_partner uuid,
  p_agora timestamptz,
  out status text,
  out segundos_24h integer,
  out dias_seguidos integer,
  out bloqueio text,
  out liberado_em timestamptz,
  out alertas text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  limite        constant integer  := 43200;            -- 12 h
  alerta_10h    constant integer  := 36000;
  alerta_11h30  constant integer  := 41400;
  descanso      constant interval := interval '11 hours';
  folga         constant interval := interval '24 hours';
  fuso          constant text     := 'America/Sao_Paulo';
  fim_trabalho  timestamptz;  -- começo do trecho fora do ar atual
  fim_descanso  timestamptz;  -- fim do último descanso de 24 h
  hoje          date := (p_agora at time zone 'America/Sao_Paulo')::date;
  ativos        date[];
  dia           date;
  seguidos_ontem integer := 0;
  lib_diario    timestamptz;
  lib_descanso  timestamptz;
  lib_folga     timestamptz;
  lib_escolhida timestamptz;
begin
  alertas := '{}';
  bloqueio := 'nenhum';

  select e.status into status
    from public.shift_events e
   where e.partner_id = p_partner and e.occurred_at <= p_agora
   order by e.occurred_at desc, e.id desc
   limit 1;
  status := coalesce(status, 'offline');

  segundos_24h := private.segundos_trabalhados(p_partner, p_agora - interval '24 hours', p_agora);

  if status = 'offline' then
    select max(x.occurred_at) into fim_trabalho
      from (
        select e.occurred_at, e.status,
               lag(e.status) over (order by e.occurred_at, e.id) as antes
          from public.shift_events e
         where e.partner_id = p_partner and e.occurred_at <= p_agora
      ) x
     where x.status = 'offline' and x.antes in ('online', 'on_ride');
  end if;

  -- Limite diário e descanso de 11 h.
  if segundos_24h >= limite then
    lib_diario := private.fim_do_limite_diario(p_partner, p_agora);
  end if;
  if fim_trabalho is not null
     and p_agora < fim_trabalho + descanso
     and private.segundos_trabalhados(p_partner, fim_trabalho - interval '24 hours', fim_trabalho) >= limite then
    lib_descanso := fim_trabalho + descanso;
  end if;

  -- Folga: dias ativos seguidos desde o último descanso de 24 h.
  select max(x.prox) into fim_descanso
    from (
      select e.status, e.occurred_at,
             lead(e.occurred_at) over (order by e.occurred_at, e.id) as prox
        from public.shift_events e
       where e.partner_id = p_partner and e.occurred_at <= p_agora
    ) x
   where x.status = 'offline' and x.prox is not null and x.prox - x.occurred_at >= folga;
  if fim_trabalho is not null and p_agora - fim_trabalho >= folga then
    fim_descanso := p_agora; -- já está fora do ar há 24 h: a folga foi cumprida
  end if;

  select array_agg(d) into ativos
    from (
      select distinct (r.finished_at at time zone fuso)::date as d
        from public.rides r
       where r.driver_id = p_partner
         and r.status = 'completed'
         and r.finished_at <= p_agora
         and r.finished_at > p_agora - interval '15 days'
         and r.finished_at > coalesce(fim_descanso, '-infinity'::timestamptz)
    ) dias;
  ativos := coalesce(ativos, '{}');

  dia := hoje - 1;
  while dia = any (ativos) loop
    seguidos_ontem := seguidos_ontem + 1;
    dia := dia - 1;
  end loop;
  dias_seguidos := seguidos_ontem + (case when hoje = any (ativos) then 1 else 0 end);

  -- A folga trava o "Ficar online" a partir do dia seguinte ao 6º dia ativo.
  -- Quem já está trabalhando não é tirado do ar por ela.
  if seguidos_ontem >= 6 and status = 'offline' and fim_trabalho is not null then
    lib_folga := fim_trabalho + folga;
  end if;

  -- Folga escolhida (25/11/2026): hoje é o dia de folga, das 0h às 24h.
  if exists (select 1 from public.driver_days_off f
              where f.partner_id = p_partner and f.day_off = hoje) then
    lib_escolhida := (hoje + 1)::timestamp at time zone fuso;
  end if;

  liberado_em := greatest(lib_diario, lib_descanso, lib_folga, lib_escolhida);
  if liberado_em is not null then
    bloqueio := case liberado_em
                  when lib_escolhida then 'folga_escolhida'
                  when lib_folga     then 'folga'
                  when lib_descanso  then 'descanso'
                  else 'limite_diario'
                end;
  end if;

  if segundos_24h >= alerta_11h30 and segundos_24h < limite then
    alertas := array_append(alertas, 'onze_e_meia');
  elsif segundos_24h >= alerta_10h and segundos_24h < limite then
    alertas := array_append(alertas, 'dez_horas');
  end if;
  if dias_seguidos >= 5 and bloqueio not in ('folga', 'folga_escolhida') then
    alertas := array_append(alertas, 'programar_folga');
  end if;
end;
$$;

create or replace function private.impor_jornada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j record;
begin
  -- Ficar offline é sempre permitido; Em corrida já passou pela checagem do aceite.
  if new.status <> 'online' then
    return new;
  end if;

  select * into j from private.jornada_em(new.partner_id, new.occurred_at);
  if j.bloqueio = 'nenhum' then
    return new;
  end if;

  -- Corrida que estourou o limite ou entrou no dia de folga terminou: sai do ar.
  if j.status = 'on_ride' then
    new.status := 'offline';
    new.source := 'system_fatigue';
    return new;
  end if;

  raise exception 'jornada: % até %',
    case j.bloqueio
      when 'folga_escolhida' then 'hoje é o seu dia de folga'
      when 'folga'           then 'folga de 24 horas depois de 6 dias seguidos'
      when 'descanso'        then 'descanso de 11 horas em andamento'
      else 'limite de 12 horas online em 24 horas'
    end,
    to_char(j.liberado_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')
    using errcode = 'check_violation';
end;
$$;

-- A tarefa de cada minuto também tira do ar, no dia de folga, quem está online e livre.
create or replace function private.encerrar_jornadas_excedidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  hoje  date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  n     integer := 0;
  r     record;
begin
  for r in
    select p.id
      from public.profiles p
      cross join lateral (
        select e.status from public.shift_events e
         where e.partner_id = p.id
         order by e.occurred_at desc, e.id desc
         limit 1
      ) ultimo
     where p.kind in ('driver', 'motorcyclist')
       and ultimo.status = 'online'
  loop
    if private.segundos_trabalhados(r.id, agora - interval '24 hours', agora) >= 43200
       or exists (select 1 from public.driver_days_off f where f.partner_id = r.id and f.day_off = hoje) then
      insert into public.shift_events (partner_id, status, source)
      values (r.id, 'offline', 'system_fatigue');
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- -----------------------------------------------------------------------------
-- O que o app do motorista lê: horas da semana e a folga
-- -----------------------------------------------------------------------------
create function public.minha_semana()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid     uuid := auth.uid();
  agora   timestamptz := clock_timestamp();
  fuso    constant text := 'America/Sao_Paulo';
  hoje    date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  semana  date := private.inicio_da_semana((clock_timestamp() at time zone 'America/Sao_Paulo')::date);
  aberta  date := private.semana_da_escolha(clock_timestamp());
  cidade  smallint;
  atual   public.driver_days_off;
  escolha public.driver_days_off;
  dias    jsonb;
  opcoes  jsonb;
begin
  if uid is null then
    raise exception 'entre na sua conta para ver a semana' using errcode = 'insufficient_privilege';
  end if;
  select p.city_id into cidade from public.profiles p where p.id = uid;
  select * into atual from public.driver_days_off f where f.partner_id = uid and f.week_start = semana;
  select * into escolha from public.driver_days_off f where f.partner_id = uid and f.week_start = aberta;

  select coalesce(jsonb_agg(d order by d), '[]') into dias
    from (
      select distinct (r.finished_at at time zone fuso)::date as d
        from public.rides r
       where r.driver_id = uid and r.status = 'completed'
         and r.finished_at >= semana::timestamp at time zone fuso
    ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'dia', g.d,
           'livre', cidade is not null and private.vagas_de_folga(cidade, g.d, uid) > 0
         ) order by g.d), '[]')
    into opcoes
    from (select (aberta + i) as d from generate_series(0, 6) i) g
   where g.d > hoje;

  return jsonb_build_object(
    'agora',            agora,
    'semana',           semana,
    'segundos_hoje',    private.segundos_trabalhados(uid, hoje::timestamp at time zone fuso, agora),
    'segundos_semana',  private.segundos_trabalhados(uid, semana::timestamp at time zone fuso, agora),
    'dias_trabalhados', dias,
    'folga',            case when atual.day_off is null then null
                             else jsonb_build_object('dia', atual.day_off, 'escolhida_por', atual.chosen_by) end,
    'escolha', jsonb_build_object(
      'semana',    aberta,
      'prazo',     private.prazo_da_folga(aberta),
      'escolhido', escolha.day_off,
      'escolhida_por', escolha.chosen_by,
      'opcoes',    opcoes
    )
  );
end;
$$;

comment on function public.minha_semana() is
  'Horas de hoje e da semana, dias com corrida, folga desta semana e a escolha aberta (25/11/2026).';

-- -----------------------------------------------------------------------------
-- O que o painel operacional lê: só a equipe, só dados do motorista
-- -----------------------------------------------------------------------------
create function public.painel_motoristas()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora  timestamptz := clock_timestamp();
  fuso   constant text := 'America/Sao_Paulo';
  sinal  constant interval := interval '3 minutes';
  hoje   date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  semana date := private.inicio_da_semana((clock_timestamp() at time zone 'America/Sao_Paulo')::date);
  lista  jsonb;
  cidades jsonb;
  horas  jsonb;
  folgas jsonb;
begin
  if not (coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
          or private.has_staff_role(array['support', 'ops', 'admin'])) then
    raise exception 'só a equipe da VMob vê o painel' using errcode = 'insufficient_privilege';
  end if;

  drop table if exists pg_temp._m;
  create temp table _m on commit drop as
  select p.id, p.full_name, p.city_id, c.name as cidade,
         j.status as status_jornada, j.bloqueio,
         loc.updated_at as ultima_posicao,
         f.day_off as folga,
         private.segundos_trabalhados(p.id, hoje::timestamp at time zone fuso, agora) as seg_hoje,
         private.segundos_trabalhados(p.id, semana::timestamp at time zone fuso, agora) as seg_semana,
         (select round(avg(rt.stars)::numeric, 2) from public.ratings rt
           where rt.target_id = p.id) as nota,
         (select count(*) from public.ratings rt
           where rt.target_id = p.id and rt.created_at > agora - interval '30 days'
             and rt.tags && array['Motorista grosseiro ou inadequado',
                                  'Condução perigosa ou excesso de velocidade']) as reclamacoes_30d
    from public.profiles p
    join public.cities c on c.id = p.city_id
    cross join lateral private.jornada_em(p.id, agora) j
    left join public.partner_locations loc on loc.partner_id = p.id
    left join public.driver_days_off f on f.partner_id = p.id and f.week_start = semana
   where p.kind = 'driver' and p.status = 'active';

  alter table _m add column situacao text;
  update _m set situacao = case
      when status_jornada in ('online', 'on_ride')
           and (ultima_posicao is null or ultima_posicao < agora - sinal) then 'sem_sinal'
      when status_jornada = 'online'  then 'online'
      when status_jornada = 'on_ride' then 'em_corrida'
      when folga = hoje or bloqueio in ('folga', 'folga_escolhida') then 'folga'
      when bloqueio in ('descanso', 'limite_diario') then 'descanso'
      else 'fora_do_ar'
    end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'nome', full_name, 'cidade', cidade, 'situacao', situacao,
           'horas_hoje', round(seg_hoje / 3600.0, 1), 'horas_semana', round(seg_semana / 3600.0, 1),
           'folga', folga, 'nota', nota, 'reclamacoes_30d', reclamacoes_30d
         ) order by cidade, full_name), '[]')
    into lista from _m;

  select coalesce(jsonb_agg(x order by x ->> 'cidade'), '[]') into cidades
    from (
      select jsonb_build_object(
               'cidade', cidade,
               'aprovados', count(*),
               'online', count(*) filter (where situacao = 'online'),
               'em_corrida', count(*) filter (where situacao = 'em_corrida'),
               'sem_sinal', count(*) filter (where situacao = 'sem_sinal'),
               'folga', count(*) filter (where situacao = 'folga'),
               'descanso', count(*) filter (where situacao = 'descanso'),
               'fora_do_ar', count(*) filter (where situacao = 'fora_do_ar')
             ) as x
        from _m group by cidade
    ) t;

  -- Motoristas que ficaram online em cada hora de hoje, por cidade.
  select coalesce(jsonb_agg(jsonb_build_object('cidade', cidade, 'hora', hora, 'motoristas', n)
                            order by cidade, hora), '[]')
    into horas
    from (
      select m.cidade, h.hora, count(distinct m.id) as n
        from _m m
        cross join lateral (
          select extract(hour from (hh at time zone fuso))::integer as hora, hh
            from generate_series(hoje::timestamp at time zone fuso,
                                 least(agora, (hoje + 1)::timestamp at time zone fuso),
                                 interval '1 hour') hh
        ) h
       where private.segundos_trabalhados(m.id, h.hh, least(h.hh + interval '1 hour', agora)) > 0
       group by m.cidade, h.hora
    ) t;

  select coalesce(jsonb_agg(jsonb_build_object('cidade', c.name, 'dia', f.day_off, 'motoristas', f.n)
                            order by c.name, f.day_off), '[]')
    into folgas
    from (select city_id, day_off, count(*) as n from public.driver_days_off
           where week_start = semana group by city_id, day_off) f
    join public.cities c on c.id = f.city_id;

  return jsonb_build_object(
    'agora', agora,
    'semana', semana,
    'por_cidade', cidades,
    'online_por_hora', horas,
    'folgas_da_semana', folgas,
    'motoristas', lista
  );
end;
$$;

comment on function public.painel_motoristas() is
  'Motoristas online por cidade, por hora, folgas da semana e a ficha curta de cada um. Só equipe ou service_role. Sem posição, celular nem documentos (LGPD).';

-- -----------------------------------------------------------------------------
-- Tarefa semanal: segunda às 18h05 (21h05 UTC) distribui as folgas que faltam
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('vmob-folga-automatica', '5 21 * * 1',
      $c$select private.distribuir_folgas(private.inicio_da_semana((now() at time zone 'America/Sao_Paulo')::date))$c$);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.inicio_da_semana(date) from public;
revoke all on function private.prazo_da_folga(date) from public;
revoke all on function private.semana_da_escolha(timestamptz) from public;
revoke all on function private.vagas_de_folga(smallint, date, uuid) from public;
revoke all on function private.distribuir_folgas(date) from public;

revoke all on function public.escolher_folga(date) from public, anon;
revoke all on function public.minha_semana() from public, anon;
revoke all on function public.painel_motoristas() from public, anon;
grant execute on function public.escolher_folga(date) to authenticated;
grant execute on function public.minha_semana() to authenticated;
grant execute on function public.painel_motoristas() to authenticated, service_role;

commit;
