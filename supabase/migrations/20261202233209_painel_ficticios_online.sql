-- Painel: motoristas fictícios aparecem como Online, marcados como teste (02/12/2026).
--
-- Os fictícios (e-mail @vmob.invalid, sem senha) ficam sempre online para os testes do
-- fundador, mas ninguém manda a posição deles, então o painel os mostrava "sem sinal".
-- Agora private.frota_agora não aplica a regra de sinal a eles e devolve a coluna
-- `teste`; a Frota e o Mapa ao vivo levam essa marca para a tela, que mostra a etiqueta
-- "Teste". Nada muda para os motoristas de verdade.

drop function private.frota_agora(timestamptz);

create function private.frota_agora(p_agora timestamptz)
returns table (
  id uuid, nome text, city_id smallint, cidade text, situacao text, ultimo_sinal timestamptz,
  segundos_24h integer, alertas text[], teste boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.city_id, c.name,
         case
           when j.status in ('online', 'on_ride')
                and not private.conta_ficticia(p.id) -- fictício não manda posição
                and (loc.updated_at is null or loc.updated_at < p_agora - interval '3 minutes') then 'sem_sinal'
           when j.status = 'online'  then 'online'
           when j.status = 'on_ride' then 'em_corrida'
           when j.bloqueio in ('folga', 'folga_escolhida') then 'folga'
           when j.bloqueio in ('descanso', 'limite_diario') then 'descanso'
           else 'fora_do_ar'
         end,
         loc.updated_at, j.segundos_24h, j.alertas,
         private.conta_ficticia(p.id)
    from public.profiles p
    join public.cities c on c.id = p.city_id
    cross join lateral private.jornada_em(p.id, p_agora) j
    left join public.partner_locations loc on loc.partner_id = p.id
   where p.kind = 'driver' and p.status = 'active';
$$;

revoke all on function private.frota_agora(timestamptz) from public;

-- Frota: igual à de 29/11/2026, mais o campo `teste`.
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
           'ultimo_sinal', f.ultimo_sinal, 'teste', f.teste,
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

-- Mapa ao vivo: igual ao de 29/11/2026, mais o campo `teste`.
create or replace function public.painel_mapa(p_city_id smallint default null)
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
           'lat', l.lat, 'lng', l.lng, 'ultimo_sinal', l.updated_at, 'teste', f.teste)), '[]')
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
