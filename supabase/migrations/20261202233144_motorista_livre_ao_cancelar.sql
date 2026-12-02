-- Motorista livre quando a corrida aceita é cancelada por outro (02/12/2026).
--
-- Defeito: só os cancelamentos feitos pelo motorista (cancelar_corrida_motorista,
-- passageiro_nao_veio) devolviam o motorista para Online. Quando o passageiro, o sistema
-- ou o VMob Pay cancelava uma corrida já aceita, o motorista ficava "Em corrida" para
-- sempre: não recebia corrida nova e a jornada contava esse tempo como trabalho
-- (aconteceu em 23/11/2026 com o motorista de teste do fundador).
--
-- Agora, ao cancelar uma corrida aceita ou em andamento por quem não é o motorista,
-- ele volta para Online. Se já passou das 12 horas, o trigger da jornada o tira do ar.

create or replace function private.motorista_livre_ao_cancelar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled'
     and old.status in ('accepted', 'in_progress')
     and new.driver_id is not null
     and new.cancelled_by is distinct from 'driver' -- o motorista já volta pela própria função
     and private.status_do_parceiro(new.driver_id) = 'on_ride' then
    insert into public.shift_events (partner_id, status) values (new.driver_id, 'online');
  end if;
  return null;
end;
$$;

revoke all on function private.motorista_livre_ao_cancelar() from public, anon, authenticated;

drop trigger if exists rides_motorista_livre_ao_cancelar on public.rides;
create trigger rides_motorista_livre_ao_cancelar
  after update of status on public.rides
  for each row execute function private.motorista_livre_ao_cancelar();
