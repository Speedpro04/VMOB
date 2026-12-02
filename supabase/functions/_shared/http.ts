// Respostas JSON e CORS das Edge Functions da VMob.

const ORIGENS = new Set([
  'https://vmob.online',
  'https://motorista.vmob.online',
  'https://painel-operacional.vmob.online',
]);

export function cors(req: Request): Record<string, string> {
  const origem = req.headers.get('origin') ?? '';
  const permitida = ORIGENS.has(origem) || /^http:\/\/localhost:\d+$/.test(origem);
  return {
    'access-control-allow-origin': permitida ? origem : 'https://vmob.online',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

export function json(dados: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extra },
  });
}
