import { CAIXA_VALE, type Coordenada } from './config';

/**
 * Busca de endereços e lugares pela Search Box API da Mapbox.
 * Fluxo da API: `suggest` enquanto a pessoa digita e `retrieve` quando ela escolhe.
 * As duas chamadas usam o mesmo `sessao`, e a Mapbox cobra por sessão.
 */

const BASE = 'https://api.mapbox.com/search/searchbox/v1';

export type Sugestao = {
  id: string;
  nome: string;
  /** Endereço ou bairro e cidade, para diferenciar lugares com o mesmo nome. */
  detalhe: string;
};

export type Lugar = {
  id: string;
  nome: string;
  detalhe: string;
  coordenada: Coordenada;
  /** Município do lugar, como a Mapbox informa (ex.: "Taubaté"). */
  cidade?: string;
};

/** Identificador de sessão de busca. Não precisa ser criptográfico. */
export function novaSessaoDeBusca(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

type Opcoes = { token: string; sessao: string; perto?: Coordenada; sinal?: AbortSignal };

export async function sugerir(texto: string, { token, sessao, perto, sinal }: Opcoes): Promise<Sugestao[]> {
  const params = new URLSearchParams({
    q: texto,
    access_token: token,
    session_token: sessao,
    language: 'pt',
    country: 'BR',
    limit: '6',
    bbox: CAIXA_VALE.join(','),
  });
  if (perto) params.set('proximity', perto.join(','));

  const corpo = await pedir(`${BASE}/suggest?${params}`, sinal);
  const lista = (corpo.suggestions ?? []) as Array<Record<string, string | undefined>>;
  return lista.map((s) => ({
    id: s.mapbox_id ?? '',
    nome: s.name ?? '',
    detalhe: s.full_address ?? s.place_formatted ?? s.address ?? '',
  }));
}

export async function detalhar(id: string, { token, sessao, sinal }: Opcoes): Promise<Lugar | null> {
  const params = new URLSearchParams({ access_token: token, session_token: sessao, language: 'pt' });
  const corpo = await pedir(`${BASE}/retrieve/${encodeURIComponent(id)}?${params}`, sinal);
  return primeiroLugar(corpo);
}

/** Endereço do ponto, para mostrar onde fica o embarque. */
export async function enderecoDe(ponto: Coordenada, token: string, sinal?: AbortSignal): Promise<Lugar | null> {
  const params = new URLSearchParams({
    longitude: String(ponto[0]),
    latitude: String(ponto[1]),
    access_token: token,
    language: 'pt',
    limit: '1',
  });
  return primeiroLugar(await pedir(`${BASE}/reverse?${params}`, sinal));
}

function primeiroLugar(corpo: Record<string, unknown>): Lugar | null {
  type Propriedades = Record<string, string | undefined> & { context?: { place?: { name?: string } } };
  const f = (corpo.features as Array<{ geometry?: { coordinates?: number[] }; properties?: Propriedades }>)?.[0];
  const c = f?.geometry?.coordinates;
  if (!f || !c || c.length < 2) return null;
  const p = f.properties ?? {};
  return {
    id: p.mapbox_id ?? `${c[0]},${c[1]}`,
    nome: p.name ?? p.full_address ?? 'Local no mapa',
    detalhe: p.full_address ?? p.place_formatted ?? '',
    coordenada: [c[0], c[1]],
    cidade: p.context?.place?.name,
  };
}

export class ErroBusca extends Error {
  constructor(
    public readonly tipo: 'sem-conexao' | 'token' | 'limite' | 'servico',
    mensagem: string,
  ) {
    super(mensagem);
  }
}

async function pedir(url: string, sinal?: AbortSignal): Promise<Record<string, unknown>> {
  let resposta: Response;
  try {
    resposta = await fetch(url, { signal: sinal });
  } catch (erro) {
    if ((erro as Error).name === 'AbortError') throw erro;
    throw new ErroBusca('sem-conexao', 'Sem conexão com a internet. Confira o sinal e tente de novo.');
  }
  if (resposta.status === 401 || resposta.status === 403) {
    throw new ErroBusca('token', 'A busca de endereços está sem acesso. Avise o suporte da VMob.');
  }
  if (resposta.status === 429) {
    throw new ErroBusca('limite', 'Muitas buscas seguidas. Aguarde alguns segundos e tente de novo.');
  }
  if (!resposta.ok) {
    throw new ErroBusca('servico', 'A busca de endereços não respondeu. Tente de novo em instantes.');
  }
  return (await resposta.json()) as Record<string, unknown>;
}
