-- VMob Pay, etapa 2: o banco chama a Edge Function pay-robo.
--
--   - private.pay_robo_chave  chave aleatória gerada aqui; nunca sai do banco
--                             a não ser no cabeçalho x-robo-chave da chamada
--   - pay_robo_confere(text)  a pay-robo confere a chave (só service_role)
--   - private.pay_chamar_robo  chama a pay-robo só quando há trabalho:
--                             fila a cada minuto, conferência de hora em hora
-- Com pay_config.enabled = false nada é chamado.

create table private.pay_robo_chave (
  id    smallint primary key default 1 check (id = 1),
  chave text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  criada_em timestamptz not null default now()
);
insert into private.pay_robo_chave default values;
revoke all on private.pay_robo_chave from public, anon, authenticated;

comment on table private.pay_robo_chave is
  'Chave que o pg_cron manda à Edge Function pay-robo. Para trocar: update ... set chave = default.';

create function public.pay_robo_confere(p_chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(length(p_chave) = 64
     and p_chave = (select chave from private.pay_robo_chave where id = 1), false);
$$;
revoke all on function public.pay_robo_confere(text) from public, anon, authenticated;
grant execute on function public.pay_robo_confere(text) to service_role;

-- Há trabalho para a tarefa? (separado para os testes, que não têm pg_net)
create function private.pay_robo_tem_trabalho(p_tarefa text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select enabled from public.pay_config limit 1), false)
     and case p_tarefa
           when 'fila' then exists (
             select 1 from public.pay_outbox o
              where (o.status = 'pendente' and o.next_try_at <= now())
                 or (o.status = 'enviando' and o.sent_at < now() - interval '10 minutes'))
           when 'conferir' then true
           else false
         end;
$$;
revoke all on function private.pay_robo_tem_trabalho(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Agendamento. Nos testes locais (sem pg_net e pg_cron) este bloco não roda.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then

    create or replace function private.pay_chamar_robo(p_tarefa text)
    returns bigint
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    begin
      if not private.pay_robo_tem_trabalho(p_tarefa) then
        return null;
      end if;
      return net.http_post(
        url := 'https://perrnmuiqrgcsomsebzx.supabase.co/functions/v1/pay-robo',
        body := jsonb_build_object('tarefa', p_tarefa),
        headers := jsonb_build_object(
          'content-type', 'application/json',
          'x-robo-chave', (select chave from private.pay_robo_chave where id = 1)),
        timeout_milliseconds := 120000);
    end;
    $f$;
    revoke all on function private.pay_chamar_robo(text) from public, anon, authenticated;

    perform cron.schedule('vmob-pay-fila', '* * * * *', 'select private.pay_chamar_robo(''fila'')');
    perform cron.schedule('vmob-pay-conferir', '17 * * * *', 'select private.pay_chamar_robo(''conferir'')');
  end if;
end;
$$;
