-- =============================================================================
-- VMob | Jornada imposta no servidor e ganhos do motorista (23/11/2026)
-- PRD, capítulo 5. Tudo é calculado com o relógio do servidor, nunca o do celular.
--
--   - 12 h online (Online ou Em corrida) numa janela móvel de 24 h: o motorista
--     sai do ar e não aceita corrida nova.
--   - Corrida que estoura as 12 h termina normalmente; ao acabar, o motorista
--     sai do ar em vez de voltar a ficar online (sugestão do PRD 5.4, aprovada).
--   - Depois de bater 12 h, o "Ficar online" só volta com 11 h contínuas de
--     descanso E com a janela de 24 h abaixo de 12 h. Vale o que terminar
--     depois, e o app mostra o horário exato de liberação (PRD 5.4).
--   - Folga: depois de 6 dias seguidos de atividade (dia ativo = ao menos uma
--     corrida concluída, no fuso de São Paulo), o "Ficar online" trava até
--     completar 24 h contínuas fora do ar. 24 h fora do ar zeram a contagem.
--   - Corrida só é aceita por motorista online e liberado.
--   - Uma tarefa a cada minuto (pg_cron) tira do ar quem passou de 12 h online.
--
-- Nenhuma tabela nova: shift_events e rides já existem, são auditáveis e
-- shift_events é somente inclusão.
-- =============================================================================

create index rides_driver_completed_idx
  on public.rides (driver_id, finished_at desc)
  where status = 'completed';

-- -----------------------------------------------------------------------------
-- Segundos trabalhados (Online ou Em corrida) entre p_ini e p_fim.
-- -----------------------------------------------------------------------------
create function private.segundos_trabalhados(p_partner uuid, p_ini timestamptz, p_fim timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    -- O último evento antes da janela diz em que status ela começou.
    select coalesce(
      (select max(e.occurred_at) from public.shift_events e
        where e.partner_id = p_partner and e.occurred_at <= p_ini),
      p_ini) as desde
  ), ev as (
    select e.status, e.occurred_at as ini,
           lead(e.occurred_at) over (order by e.occurred_at, e.id) as prox
      from public.shift_events e, base
     where e.partner_id = p_partner
       and e.occurred_at >= base.desde
       and e.occurred_at <= p_fim
  )
  select coalesce(sum(extract(epoch from
           least(coalesce(prox, p_fim), p_fim) - greatest(ini, p_ini))), 0)::integer
    from ev
   where status in ('online', 'on_ride')
     and coalesce(prox, p_fim) > p_ini;
$$;

-- -----------------------------------------------------------------------------
-- Quando a janela de 24 h volta a ficar abaixo de 12 h, se ele não trabalhar mais.
-- Nulo = já está abaixo.
-- -----------------------------------------------------------------------------
create function private.fim_do_limite_diario(p_partner uuid, p_agora timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  limite  constant integer := 43200; -- 12 h
  janela  constant interval := interval '24 hours';
  excesso integer;
  trecho  record;
  duracao integer;
begin
  excesso := private.segundos_trabalhados(p_partner, p_agora - janela, p_agora) - limite;
  if excesso < 0 then
    return null;
  end if;

  -- O trabalho mais antigo da janela sai primeiro: quando sair o excesso mais
  -- um segundo, a soma fica abaixo de 12 h.
  for trecho in
    with base as (
      select coalesce(
        (select max(e.occurred_at) from public.shift_events e
          where e.partner_id = p_partner and e.occurred_at <= p_agora - janela),
        p_agora - janela) as desde
    ), ev as (
      select e.status, e.occurred_at as ini,
             lead(e.occurred_at) over (order by e.occurred_at, e.id) as prox
        from public.shift_events e, base
       where e.partner_id = p_partner
         and e.occurred_at >= base.desde
         and e.occurred_at <= p_agora
    )
    select greatest(ini, p_agora - janela) as a,
           least(coalesce(prox, p_agora), p_agora) as b
      from ev
     where status in ('online', 'on_ride')
       and coalesce(prox, p_agora) > p_agora - janela
     order by 1
  loop
    duracao := extract(epoch from trecho.b - trecho.a)::integer;
    if duracao > excesso then
      return trecho.a + make_interval(secs => excesso + 1) + janela;
    end if;
    excesso := excesso - duracao;
  end loop;

  return p_agora;
end;
$$;

-- -----------------------------------------------------------------------------
-- Situação da jornada de um parceiro num instante.
--   status        offline, online ou on_ride
--   segundos_24h  tempo trabalhado nas últimas 24 h
--   dias_seguidos dias ativos seguidos, contando hoje se houve corrida hoje
--   bloqueio      nenhum, limite_diario, descanso ou folga
--   liberado_em   quando o "Ficar online" volta (nulo sem bloqueio)
--   alertas       dez_horas, onze_e_meia, programar_folga
-- -----------------------------------------------------------------------------
create function private.jornada_em(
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

  liberado_em := greatest(lib_diario, lib_descanso, lib_folga);
  if liberado_em is not null then
    bloqueio := case liberado_em
                  when lib_folga    then 'folga'
                  when lib_descanso then 'descanso'
                  else 'limite_diario'
                end;
  end if;

  if segundos_24h >= alerta_11h30 and segundos_24h < limite then
    alertas := array_append(alertas, 'onze_e_meia');
  elsif segundos_24h >= alerta_10h and segundos_24h < limite then
    alertas := array_append(alertas, 'dez_horas');
  end if;
  if dias_seguidos >= 5 and bloqueio <> 'folga' then
    alertas := array_append(alertas, 'programar_folga');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Imposição: "Ficar online" respeita a jornada.
-- -----------------------------------------------------------------------------
create function private.impor_jornada()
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

  -- Corrida que estourou as 12 h terminou: em vez de voltar online, sai do ar.
  if j.status = 'on_ride' then
    new.status := 'offline';
    new.source := 'system_fatigue';
    return new;
  end if;

  raise exception 'jornada: % até %',
    case j.bloqueio
      when 'folga'    then 'folga de 24 horas depois de 6 dias seguidos'
      when 'descanso' then 'descanso de 11 horas em andamento'
      else 'limite de 12 horas online em 24 horas'
    end,
    to_char(j.liberado_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')
    using errcode = 'check_violation';
end;
$$;

-- Dispara depois de shift_events_clock (ordem alfabética), já com o relógio do servidor.
create trigger shift_events_jornada
  before insert on public.shift_events
  for each row execute function private.impor_jornada();

-- -----------------------------------------------------------------------------
-- Imposição: só motorista online e liberado aceita corrida.
-- -----------------------------------------------------------------------------
create function private.aceite_respeita_jornada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j record;
begin
  if not (new.status = 'accepted' and old.status = 'requested') then
    return new;
  end if;

  select * into j from private.jornada_em(new.driver_id, clock_timestamp());
  if j.status <> 'online' then
    raise exception 'motorista precisa estar online para aceitar corrida'
      using errcode = 'check_violation';
  end if;
  if j.bloqueio <> 'nenhum' or j.segundos_24h >= 43200 then
    raise exception 'jornada: motorista sem liberação para corrida nova'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger rides_jornada
  before update of status on public.rides
  for each row execute function private.aceite_respeita_jornada();

-- -----------------------------------------------------------------------------
-- Tarefa periódica: tira do ar quem passou de 12 h online (fora de corrida).
-- -----------------------------------------------------------------------------
create function private.encerrar_jornadas_excedidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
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
    if private.segundos_trabalhados(r.id, agora - interval '24 hours', agora) >= 43200 then
      insert into public.shift_events (partner_id, status, source)
      values (r.id, 'offline', 'system_fatigue');
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- No Supabase a tarefa roda a cada minuto. Nos testes locais (sem pg_cron) o bloco não roda.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('vmob-jornada-12h', '* * * * *', 'select private.encerrar_jornadas_excedidas()');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- O que o app do motorista lê.
-- -----------------------------------------------------------------------------
create function public.minha_jornada()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  agora timestamptz := clock_timestamp();
  j     record;
begin
  if uid is null then
    raise exception 'entre na sua conta para ver a jornada' using errcode = 'insufficient_privilege';
  end if;
  select * into j from private.jornada_em(uid, agora);
  return jsonb_build_object(
    'agora',           agora,
    'status',          j.status,
    'segundos_24h',    j.segundos_24h,
    'limite_segundos', 43200,
    'dias_seguidos',   j.dias_seguidos,
    'bloqueio',        j.bloqueio,
    'liberado_em',     j.liberado_em,
    'alertas',         to_jsonb(j.alertas)
  );
end;
$$;

comment on function public.minha_jornada() is
  'Jornada do motorista logado, calculada pelo servidor (PRD cap. 5).';

-- Ganhos pelo preço fechado das corridas concluídas. O repasse oficial, o saldo
-- e os saques ficam no VMob Pay; aqui é só o valor das corridas.
create function public.meus_ganhos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  agora  timestamptz := clock_timestamp();
  hoje   timestamptz := date_trunc('day', agora at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  semana timestamptz := hoje - interval '6 days';
  h      record;
  s      record;
begin
  if uid is null then
    raise exception 'entre na sua conta para ver os ganhos' using errcode = 'insufficient_privilege';
  end if;

  select count(*)::integer as corridas, coalesce(sum(r.quoted_price_cents), 0)::bigint as valor_cents into h
    from public.rides r
   where r.driver_id = uid and r.status = 'completed' and r.finished_at >= hoje;

  select count(*)::integer as corridas, coalesce(sum(r.quoted_price_cents), 0)::bigint as valor_cents into s
    from public.rides r
   where r.driver_id = uid and r.status = 'completed' and r.finished_at >= semana;

  return jsonb_build_object(
    'agora',  agora,
    'hoje',   jsonb_build_object('corridas', h.corridas, 'valor_cents', h.valor_cents),
    'semana', jsonb_build_object('corridas', s.corridas, 'valor_cents', s.valor_cents)
  );
end;
$$;

comment on function public.meus_ganhos() is
  'Corridas concluídas e valor pelo preço fechado, hoje e nos últimos 7 dias. O repasse oficial vem do VMob Pay.';

-- -----------------------------------------------------------------------------
-- Privilégios: as funções internas não ficam expostas.
-- -----------------------------------------------------------------------------
revoke all on function private.segundos_trabalhados(uuid, timestamptz, timestamptz) from public;
revoke all on function private.fim_do_limite_diario(uuid, timestamptz) from public;
revoke all on function private.jornada_em(uuid, timestamptz) from public;
revoke all on function private.encerrar_jornadas_excedidas() from public;
revoke all on function private.impor_jornada() from public;
revoke all on function private.aceite_respeita_jornada() from public;

revoke all on function public.minha_jornada() from public, anon;
revoke all on function public.meus_ganhos() from public, anon;
grant execute on function public.minha_jornada() to authenticated;
grant execute on function public.meus_ganhos() to authenticated;
