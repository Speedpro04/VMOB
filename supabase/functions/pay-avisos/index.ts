// pay-avisos: recebe os avisos (webhooks) do VMob Pay. Guia de integração, seção 7.
// Publicada com a verificação de JWT desligada: a proteção é a assinatura HMAC.
// URL para o Pay gravar em VMOB_WEBHOOK_URL:
//   https://perrnmuiqrgcsomsebzx.supabase.co/functions/v1/pay-avisos

import { createClient } from 'npm:@supabase/supabase-js@2';
import { conferirAviso } from '../_shared/pay.ts';
import { json } from '../_shared/http.ts';

const env = (nome: string) => Deno.env.get(nome);
const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Caminho assinado: o da URL acima, sem domínio e sem query string.
const CAMINHO = env('PAY_WEBHOOK_PATH') || '/functions/v1/pay-avisos';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // 1. Corpo bruto e assinatura, antes de qualquer parse.
  const corpo = await req.text();
  const ok = await conferirAviso({
    chaves: env('PAY_WEBHOOK_KEYS'),
    keyId: req.headers.get('x-vmob-key-id') ?? '',
    timestamp: req.headers.get('x-vmob-timestamp') ?? '',
    assinatura: req.headers.get('x-vmob-signature') ?? '',
    caminho: CAMINHO,
    corpo,
  });
  if (!ok) {
    console.error('ALERTA pay-avisos: assinatura inválida', req.headers.get('x-request-id') ?? '');
    return json({ error: 'invalid_signature' }, 401);
  }

  // 2. Parse. 3. Grava e aplica numa transação (event_id único e version).
  let evento: unknown;
  try {
    evento = JSON.parse(corpo);
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const { data, error } = await db.rpc('pay_aviso', { p_evento: evento });
  if (error) {
    console.error('pay-avisos: falha ao gravar', error.message);
    return json({ error: 'temporary_failure' }, 500); // o Pay reenvia
  }

  // 4. 2xx só depois de gravar. Chamar motoristas não precisa de nada aqui:
  //    com o held, a corrida entra na fila e os apps dos motoristas a veem.
  return json({ ok: true, resultado: data });
});
