// Cliente assinado do VMob Pay (guia de integração v1.1, seção 4).
// Sem dependência de Deno: roda no Edge Runtime e no Node 24 (testes).

const enc = new TextEncoder();

/** Endereço do Pay até existir o subdomínio próprio (guia 3.1). */
export const PAY_API_BASE_PADRAO = 'https://odwmcqttpaunmferkrlu.supabase.co/functions/v1/vmob-api';

export type Ambiente = (nome: string) => string | undefined;

export async function hmacHex(segredo: string, mensagem: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = new Uint8Array(await crypto.subtle.sign('HMAC', chave, enc.encode(mensagem)));
  return Array.from(assinatura, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** "{timestamp}.{MÉTODO}.{caminho}.{corpo bruto}" assinado: "v1=" + hex. */
export async function assinar(
  segredo: string, timestamp: string, metodo: string, caminho: string, corpo: string,
): Promise<string> {
  return 'v1=' + await hmacHex(segredo, `${timestamp}.${metodo.toUpperCase()}.${caminho}.${corpo}`);
}

function iguais(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Lê "id:segredo,id2:segredo2" (até duas chaves na troca). */
export function lerChaves(texto: string | undefined): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const parte of (texto ?? '').split(',').map((p) => p.trim()).filter(Boolean)) {
    const i = parte.indexOf(':');
    if (i > 0) mapa.set(parte.slice(0, i), parte.slice(i + 1));
  }
  return mapa;
}

/** Confere um aviso do Pay (guia 4.4) sobre o corpo bruto, antes de qualquer parse. */
export async function conferirAviso(p: {
  chaves: string | undefined; keyId: string; timestamp: string; assinatura: string;
  caminho: string; corpo: string; agoraSeg?: number;
}): Promise<boolean> {
  const segredo = lerChaves(p.chaves).get(p.keyId);
  if (!segredo || !/^\d{9,11}$/.test(p.timestamp)) return false;
  const agora = p.agoraSeg ?? Math.floor(Date.now() / 1000);
  if (Math.abs(agora - Number(p.timestamp)) > 300) return false;
  const esperado = await assinar(segredo, p.timestamp, 'POST', p.caminho, p.corpo);
  return iguais(p.assinatura, esperado);
}

export type RespostaPay = { status: number | null; json: any; erro?: string };

/** O Pay está configurado (chave e segredo presentes)? */
export function payConfigurado(env: Ambiente): boolean {
  return Boolean(env('PAY_API_KEY_ID') && env('PAY_API_SECRET'));
}

/**
 * Chama o Pay. `caminho` começa em /v1/; a query string não entra na assinatura.
 * `corpo` já é a string exata a enviar (assina e envia os mesmos bytes).
 * Falha de rede ou tempo limite volta com status null.
 */
export async function chamarPay(
  env: Ambiente, metodo: 'GET' | 'PUT' | 'POST', caminho: string,
  corpo = '', requestId: string = crypto.randomUUID(), limiteMs = 15_000,
): Promise<RespostaPay> {
  const base = env('PAY_API_BASE') || PAY_API_BASE_PADRAO;
  const keyId = env('PAY_API_KEY_ID');
  const segredo = env('PAY_API_SECRET');
  if (!keyId || !segredo) return { status: null, json: null, erro: 'pay_nao_configurado' };

  const ts = String(Math.floor(Date.now() / 1000));
  const caminhoAssinado = caminho.split('?')[0];
  const bruto = metodo === 'GET' ? '' : corpo;
  try {
    const res = await fetch(base + caminho, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        'x-request-id': requestId,
        'x-vmob-key-id': keyId,
        'x-vmob-timestamp': ts,
        'x-vmob-signature': await assinar(segredo, ts, metodo, caminhoAssinado, bruto),
      },
      body: metodo === 'GET' ? undefined : bruto,
      signal: AbortSignal.timeout(limiteMs),
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  } catch (e) {
    return { status: null, json: null, erro: e instanceof Error ? e.message : String(e) };
  }
}

/** ISO 8601 em UTC terminando em Z, como o Pay pede. */
export function isoUtc(valor: string | Date): string {
  return new Date(valor).toISOString();
}

/** Mensagens para o passageiro e o motorista, pelo código estável do Pay. */
export const MENSAGENS: Record<string, string> = {
  passenger_has_pendings: 'Você tem uma pendência de outra corrida. Pague esta por Pix.',
  method_not_available: 'Essa forma de pagamento ainda não está disponível.',
  idempotency_conflict: 'Não deu para abrir o pagamento desta corrida. Peça outra.',
  pay_nao_configurado: 'O pagamento ainda não está ligado. Tente mais tarde.',
  temporary_failure: 'O pagamento não respondeu. Tente de novo.',
  sem_resposta: 'O pagamento não respondeu. Tente de novo.',
};
