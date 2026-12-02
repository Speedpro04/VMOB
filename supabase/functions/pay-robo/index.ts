// pay-robo: envia os fechamentos ao VMob Pay e confere o que ficou para trás.
// Chamado pelo pg_cron (private.pay_chamar_robo) só quando há trabalho:
//   { tarefa: 'fila' }      a cada minuto: complete e cancel da pay_outbox (guia 10)
//   { tarefa: 'conferir' }  de hora em hora: GET /v1/rides/{id} das corridas sem
//                           estado fechado no Pay (guia 10.3)
// Publicada com a verificação de JWT desligada; a chave x-robo-chave fica só no
// banco (private.pay_robo_chave) e é conferida por public.pay_robo_confere.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { chamarPay, payConfigurado } from '../_shared/pay.ts';
import { json } from '../_shared/http.ts';

const env = (nome: string) => Deno.env.get(nome);
const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const LIMITE_MS = 110_000; // abaixo do tempo máximo da Edge Function

async function fila() {
  const inicio = Date.now();
  const { data: lote, error } = await db.rpc('pay_fila_pegar', { p_limite: 20 });
  if (error) throw new Error(error.message);
  const resultados: Record<string, number> = {};
  for (const f of lote ?? []) {
    // Os que sobrarem ficam "enviando" e voltam sozinhos à fila em 10 minutos.
    if (Date.now() - inicio > LIMITE_MS) break;
    const res = await chamarPay(env, 'POST', `/v1/rides/${f.corrida_id}/${f.operacao}`, f.corpo, f.request_id);
    if (res.status === 401 || res.status === 409) {
      console.error(`ALERTA pay-robo: ${res.status} ${res.json?.error} na corrida ${f.corrida_id}`);
    }
    const { data: novo, error: e } = await db.rpc('pay_fila_resultado', {
      p_fila: f.fila_id, p_http: res.status, p_resposta: res.json, p_erro: res.erro ?? null,
    });
    if (e) console.error('pay-robo: pay_fila_resultado', e.message);
    resultados[novo ?? 'falhou'] = (resultados[novo ?? 'falhou'] ?? 0) + 1;
  }
  return resultados;
}

async function conferir() {
  const inicio = Date.now();
  const { data: lista, error } = await db.rpc('pay_para_conferir', { p_limite: 100 });
  if (error) throw new Error(error.message);
  const resultados: Record<string, number> = {};
  for (const c of lista ?? []) {
    if (Date.now() - inicio > LIMITE_MS) break;
    const res = await chamarPay(env, 'GET', `/v1/rides/${c.corrida_id}`);
    let r = res.status === 200 ? 'aplicado' : `http_${res.status ?? 'sem_resposta'}`;
    if (res.status === 200) {
      const { data, error: e } = await db.rpc('pay_aplicar', { p_corrida: c.corrida_id, p_estado: res.json });
      r = e ? 'falhou' : data;
    }
    resultados[r] = (resultados[r] ?? 0) + 1;
  }
  return resultados;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'method_not_allowed' }, 405);
  const { data: autorizado } = await db.rpc('pay_robo_confere', { p_chave: req.headers.get('x-robo-chave') ?? '' });
  if (autorizado !== true) return json({ erro: 'nao_autorizado' }, 401);
  if (!payConfigurado(env)) return json({ ok: true, pulou: 'pay_nao_configurado' });

  const { tarefa } = await req.json().catch(() => ({ tarefa: 'fila' }));
  try {
    const resultados = tarefa === 'conferir' ? await conferir() : await fila();
    return json({ ok: true, tarefa: tarefa === 'conferir' ? 'conferir' : 'fila', resultados });
  } catch (e) {
    console.error('pay-robo:', e instanceof Error ? e.message : e);
    return json({ ok: false }, 500);
  }
});
