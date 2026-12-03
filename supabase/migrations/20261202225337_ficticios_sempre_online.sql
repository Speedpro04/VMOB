-- Motoristas fictícios sempre online (fundador, 02/12/2026: "sempre online para teste").
--
-- Contas fictícias são as de e-mail no domínio reservado @vmob.invalid: não têm senha,
-- ninguém entra no app com elas. O robô da jornada (vmob-jornada-12h) deixa de tirá-las
-- do ar pelas 12 horas e pelo dia de folga. Nada muda para os motoristas de verdade.
-- A regra de ficar online (descanso, folga) continua valendo para todos.

create or replace function private.conta_ficticia(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = p_id and u.email like '%@vmob.invalid');
$$;

revoke all on function private.conta_ficticia(uuid) from public, anon, authenticated;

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
       and not private.conta_ficticia(p.id) -- fictícios de teste ficam sempre online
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
