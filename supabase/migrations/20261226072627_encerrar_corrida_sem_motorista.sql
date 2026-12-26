-- Corrida que nenhum motorista aceita se encerra sozinha, com ou sem pagamento (26/12/2026).
--
-- Defeito: o robô de cada minuto (vmob-pay-vencidos) só encerrava corridas com forma de
-- pagamento. Fora do piloto do VMob Pay o pedido não tem forma de pagamento, então a corrida
-- ficava em "Procurando motorista" para sempre, e o passageiro não conseguia pedir outra sem
-- cancelar antes (aconteceu com um pedido de 03/12/2026 em Pindamonhangaba).
--
-- Agora os 15 minutos na fila dos motoristas valem para toda corrida. É a mesma janela de
-- corridas_disponiveis: depois dela nenhum motorista vê o pedido. Nada é cobrado, e só a
-- corrida com pagamento avisa o Pay, como antes.
--
-- Muda só o filtro da função. O agendamento e as permissões continuam os mesmos.

create or replace function public.pay_encerrar_vencidos()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform set_config('vmob.audit_reason', 'pedido vencido sem pagamento ou sem motorista', true);
  update public.rides
     set status = 'cancelled', cancelled_by = 'system', cancel_kind = 'cancel',
         cancel_reason = case when status = 'awaiting_payment'
                              then 'sistema: pagamento não confirmado no prazo'
                              else 'sistema: nenhum motorista aceitou' end
   where (payment_method is not null and status = 'awaiting_payment'
          and requested_at < now() - interval '20 minutes')
      or (status = 'requested' and offered_at < now() - interval '15 minutes');
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function public.pay_encerrar_vencidos() is
  'A cada minuto encerra, sem taxa, o Pix não pago em 20 min e toda corrida sem aceite em 15 min na fila, com ou sem pagamento.';
