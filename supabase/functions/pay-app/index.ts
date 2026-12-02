// pay-app: o que os apps da VMob pedem ao VMob Pay, sempre pelo servidor.
// O app manda o token da sessão; os segredos do Pay nunca saem daqui.
//
//   { acao: 'abrir',      corrida }   passageiro: abre o pagamento (5.1) e devolve o QR
//   { acao: 'estado',     corrida }   passageiro: estado atual (5.5), QR de novo, held
//   { acao: 'pendencias' }            passageiro: pendências e se pode pagar em dinheiro (5.6)
//   { acao: 'saldo' }                 motorista: saldo oficial e dinheiro pausado (5.7)
//   { acao: 'extrato',    de, ate }   motorista: extrato do período (5.8)

import { createClient } from 'npm:@supabase/supabase-js@2';
import { chamarPay, isoUtc, MENSAGENS, type RespostaPay } from '../_shared/pay.ts';
import { cors, json } from '../_shared/http.ts';

const env = (nome: string) => Deno.env.get(nome);
const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Só o que o app precisa mostrar; o resto do Pay fica no servidor.
function resumo(j: any, statusCorrida?: string) {
  if (!j) return null;
  return {
    status_corrida: statusCorrida,
    pay_status: j.pay_status ?? null,
    forma: j.payment_method ?? null,
    preco_cents: j.fare_cents ?? 0,
    pendencias_cents: j.pendings_cents ?? 0,
    total_cents: j.total_cents ?? 0,
    final_cents: j.final_cents ?? 0,
    devolvido_cents: j.returned_cents ?? 0,
    pix: j.pix?.copy_paste !== undefined
      ? { copia_e_cola: j.pix.copy_paste, vence_em: j.pix.expires_at } : null,
    extras: j.extras_cents
      ? {
        valor_cents: j.extras_cents,
        status: j.extras_status,
        pix: j.extras_pix ? { copia_e_cola: j.extras_pix.copy_paste, vence_em: j.extras_pix.expires_at } : null,
      }
      : null,
  };
}

function falha(res: RespostaPay, h: Record<string, string>): Response {
  if (res.status === null) {
    const codigo = res.erro === 'pay_nao_configurado' ? 'pay_nao_configurado' : 'sem_resposta';
    return json({ erro: codigo, mensagem: MENSAGENS[codigo] }, 503, h);
  }
  const codigo = res.json?.error ?? 'erro_do_pay';
  if (res.status === 401 || res.status === 409) {
    console.error(`ALERTA pay-app: ${res.status} ${codigo}`, res.json?.detail ?? '');
  }
  return json({ erro: codigo, mensagem: MENSAGENS[codigo] ?? 'Não deu certo agora. Tente de novo.' },
    res.status >= 500 ? 503 : res.status, h);
}

async function corridaDoPassageiro(id: string, uid: string) {
  const { data } = await db.from('rides')
    .select('id, passenger_id, status, payment_method, quoted_price_cents, city_id, modal, quoted_at')
    .eq('id', id).maybeSingle();
  return data && data.passenger_id === uid ? data : null;
}

async function statusDaCorrida(id: string): Promise<string | undefined> {
  const { data } = await db.from('rides').select('status').eq('id', id).maybeSingle();
  return data?.status;
}

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ erro: 'method_not_allowed' }, 405, h);

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: sessao } = await db.auth.getUser(token);
  const uid = sessao?.user?.id;
  if (!uid) return json({ erro: 'sem_sessao', mensagem: 'Entre na sua conta de novo.' }, 401, h);

  const pedido = await req.json().catch(() => ({})) as { acao?: string; corrida?: string; de?: string; ate?: string };

  // Passageiro ----------------------------------------------------------------
  if (pedido.acao === 'abrir' || pedido.acao === 'estado') {
    if (!pedido.corrida || !UUID.test(pedido.corrida)) return json({ erro: 'corrida_invalida' }, 400, h);
    const r = await corridaDoPassageiro(pedido.corrida, uid);
    if (!r) return json({ erro: 'corrida_nao_encontrada' }, 404, h);
    if (!r.payment_method) return json({ erro: 'sem_pagamento' }, 409, h);

    let res: RespostaPay;
    if (pedido.acao === 'abrir' && r.status === 'awaiting_payment') {
      // Mesmo conteúdo em toda tentativa: o Pay responde 200 com o mesmo QR.
      const corpo = JSON.stringify({
        ride_id: r.id,
        payment_method: r.payment_method,
        fare_cents: r.quoted_price_cents,
        passenger_id: r.passenger_id,
        city_id: r.city_id,
        modal: r.modal,
        quoted_at: isoUtc(r.quoted_at),
      });
      res = await chamarPay(env, 'PUT', `/v1/rides/${r.id}/payment`, corpo);
    } else {
      res = await chamarPay(env, 'GET', `/v1/rides/${r.id}`);
      if (res.status === 404) return json(resumo({}, r.status), 200, h);
    }
    if (res.status !== 200 && res.status !== 201) return falha(res, h);

    const { error } = await db.rpc('pay_aplicar', { p_corrida: r.id, p_estado: res.json });
    if (error) console.error('pay-app: pay_aplicar', error.message);
    return json(resumo(res.json, await statusDaCorrida(r.id)), 200, h);
  }

  if (pedido.acao === 'pendencias') {
    const res = await chamarPay(env, 'GET', `/v1/passengers/${uid}/pendings`);
    if (res.status !== 200) return falha(res, h);
    return json({
      total_cents: res.json.total_cents ?? 0,
      pode_dinheiro: res.json.cash_allowed !== false,
      itens: (res.json.items ?? []).map((i: any) => ({ corrida: i.ride_id, tipo: i.kind, valor_cents: i.amount_cents, em: i.created_at })),
    }, 200, h);
  }

  // Motorista -----------------------------------------------------------------
  if (pedido.acao === 'saldo' || pedido.acao === 'extrato') {
    const { data: perfil } = await db.from('profiles').select('kind').eq('id', uid).maybeSingle();
    if (perfil?.kind !== 'driver') return json({ erro: 'so_motorista' }, 403, h);

    if (pedido.acao === 'saldo') {
      const res = await chamarPay(env, 'GET', `/v1/drivers/${uid}/balance`);
      if (res.status !== 200) return falha(res, h);
      await db.rpc('pay_motorista_dinheiro', { p_motorista: uid, p_pausado: res.json.cash_paused === true });
      return json({
        saldo_cents: res.json.balance_cents ?? 0,
        dinheiro_pausado: res.json.cash_paused === true,
        limite_negativo_cents: res.json.negative_limit_cents ?? 0,
      }, 200, h);
    }

    const de = Date.parse(pedido.de ?? ''), ate = Date.parse(pedido.ate ?? '');
    if (!Number.isFinite(de) || !Number.isFinite(ate) || ate <= de || ate - de > 92 * 86_400_000) {
      return json({ erro: 'periodo_invalido', mensagem: 'Escolha um período de até 92 dias.' }, 400, h);
    }
    const q = `?from=${encodeURIComponent(isoUtc(new Date(de)))}&to=${encodeURIComponent(isoUtc(new Date(ate)))}`;
    const res = await chamarPay(env, 'GET', `/v1/drivers/${uid}/statement${q}`);
    if (res.status !== 200) return falha(res, h);
    return json({
      abertura_cents: res.json.opening_cents ?? 0,
      fechamento_cents: res.json.closing_cents ?? 0,
      itens: (res.json.items ?? []).map((i: any) => ({ em: i.at, tipo: i.kind, corrida: i.ride_id, valor_cents: i.amount_cents })),
    }, 200, h);
  }

  return json({ erro: 'acao_desconhecida' }, 400, h);
});
