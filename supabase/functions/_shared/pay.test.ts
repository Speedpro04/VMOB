// Testes do cliente assinado do VMob Pay (Node 24: node pay.test.ts).
import assert from 'node:assert/strict';
import { assinar, conferirAviso, lerChaves, chamarPay, isoUtc } from './pay.ts';

const SEGREDO = 'segredo-de-teste-com-32-caracteres!!';
let falhas = 0;
async function teste(nome: string, fn: () => Promise<void> | void) {
  try { await fn(); console.log('ok  ', nome); } catch (e) { falhas++; console.error('FALHOU', nome, e); }
}

await teste('vetor 12.1 do guia', async () => {
  assert.equal(
    await assinar(SEGREDO, '1796190000', 'GET', '/v1/rides/00000000-0000-4000-8000-000000000000', ''),
    'v1=49dc6b26952fbf0c7acbca6becce395badef6bfea1d98dc88ae09e4e2de83c7a');
});

await teste('lerChaves aceita duas chaves na troca', () => {
  const m = lerChaves(' w2026-12:abc:def , w2027-01:xyz ');
  assert.equal(m.get('w2026-12'), 'abc:def');
  assert.equal(m.get('w2027-01'), 'xyz');
  assert.equal(lerChaves(undefined).size, 0);
});

const corpo = '{"event_id":"e1","type":"ride.payment_updated"}';
const caminho = '/functions/v1/pay-avisos';
const ts = '1796190000';
const assinatura = await assinar(SEGREDO, ts, 'POST', caminho, corpo);
const base = { chaves: `w1:${SEGREDO}`, keyId: 'w1', timestamp: ts, assinatura, caminho, corpo, agoraSeg: 1796190010 };

await teste('aviso assinado certo passa', async () => assert.equal(await conferirAviso(base), true));
await teste('corpo alterado reprova', async () => assert.equal(await conferirAviso({ ...base, corpo: corpo + ' ' }), false));
await teste('chave desconhecida reprova', async () => assert.equal(await conferirAviso({ ...base, keyId: 'w9' }), false));
await teste('mais de 300 s reprova', async () => assert.equal(await conferirAviso({ ...base, agoraSeg: 1796190301 }), false));
await teste('sem chaves configuradas reprova', async () => assert.equal(await conferirAviso({ ...base, chaves: undefined }), false));
await teste('caminho diferente reprova', async () => assert.equal(await conferirAviso({ ...base, caminho: '/x' }), false));

await teste('chamarPay sem segredo não chama nada', async () => {
  const r = await chamarPay(() => undefined, 'GET', '/v1/rides/x');
  assert.equal(r.status, null);
  assert.equal(r.erro, 'pay_nao_configurado');
});

await teste('chamarPay assina o caminho sem query e envia o mesmo corpo', async () => {
  const original = globalThis.fetch;
  let visto: { url: string; init: RequestInit } | null = null;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    visto = { url, init };
    return new Response('{"ok":true}', { status: 200 });
  }) as typeof fetch;
  try {
    const env = (n: string) => ({ PAY_API_KEY_ID: 'k1', PAY_API_SECRET: SEGREDO, PAY_API_BASE: 'https://pay.exemplo' } as Record<string, string>)[n];
    const r = await chamarPay(env, 'GET', '/v1/drivers/d1/statement?from=a&to=b', 'ignorado', 'req-1');
    assert.equal(r.status, 200);
    const h = visto!.init.headers as Record<string, string>;
    assert.equal(visto!.url, 'https://pay.exemplo/v1/drivers/d1/statement?from=a&to=b');
    assert.equal(h['x-request-id'], 'req-1');
    assert.equal(h['x-vmob-signature'], await assinar(SEGREDO, h['x-vmob-timestamp'], 'GET', '/v1/drivers/d1/statement', ''));
    assert.equal(visto!.init.body, undefined);

    const c = '{"a":1}';
    await chamarPay(env, 'POST', '/v1/rides/r1/complete', c, 'req-2');
    const h2 = visto!.init.headers as Record<string, string>;
    assert.equal(visto!.init.body, c);
    assert.equal(h2['x-vmob-signature'], await assinar(SEGREDO, h2['x-vmob-timestamp'], 'POST', '/v1/rides/r1/complete', c));
  } finally {
    globalThis.fetch = original;
  }
});

await teste('isoUtc termina em Z', () => assert.equal(isoUtc('2026-12-02 15:00:00-03'), '2026-12-02T18:00:00.000Z'));

if (falhas) { console.error(`${falhas} teste(s) do cliente do Pay falharam`); process.exit(1); }
console.log('Cliente do Pay: todos os testes passaram.');
