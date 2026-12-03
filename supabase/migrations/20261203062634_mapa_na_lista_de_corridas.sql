-- Mapa na lista de corridas do motorista (03/12/2026, pedido do fundador).
--
-- O motorista precisa ver no mapa onde fica o embarque e o destino antes de aceitar, como nos
-- apps do setor. A lista passa a trazer as coordenadas [lng, lat] de embarque e destino, as
-- mesmas que minha_corrida_motorista já entrega depois do aceite. Nada novo é exposto: o
-- endereço do embarque e do destino já aparecia na lista em texto. O resto da função não muda.

create or replace function public.corridas_disponiveis()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := private.exigir_motorista_ativo();
  sem_dinheiro boolean;
  piloto boolean := private.no_piloto(uid);
begin
  if private.status_do_parceiro(uid) <> 'online' then
    return '[]'::jsonb;
  end if;
  select coalesce(f.cash_paused, false) into sem_dinheiro from public.pay_flags f where f.profile_id = uid;
  sem_dinheiro := coalesce(sem_dinheiro, false);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',            r.id,
             'passageiro',    split_part(btrim(pa.full_name), ' ', 1),
             'origem',        r.origin_label,
             'destino',       r.dest_label,
             'origem_coord',  case when r.origin_lng is null then null else jsonb_build_array(r.origin_lng, r.origin_lat) end,
             'destino_coord', case when r.dest_lng is null then null else jsonb_build_array(r.dest_lng, r.dest_lat) end,
             'km',            r.distance_km,
             'min',           r.duration_min,
             'preco_cents',   r.quoted_price_cents,
             'parte_cents',   round(r.quoted_price_cents * 0.75)::integer,
             'pagamento',     r.payment_method,
             'teste',         r.pricing_reason = 'pilot',
             'pedida_em',     r.offered_at)
           order by r.offered_at)
      from public.rides r
      join public.profiles pa on pa.id = r.passenger_id
     where r.status = 'requested'
       and r.offered_at > clock_timestamp() - interval '15 minutes'
       and r.passenger_id <> uid
       and (r.pricing_reason is distinct from 'pilot' or piloto)
       and not (sem_dinheiro and r.payment_method = 'cash')
       and private.corrida_ao_alcance(uid, r)
       and not exists (select 1 from public.user_blocks b
                        where (b.blocker_id = r.passenger_id and b.blocked_id = uid)
                           or (b.blocker_id = uid and b.blocked_id = r.passenger_id))
  ), '[]'::jsonb);
end;
$$;
