import type { Coordenada } from './config';

export type Rota = {
  /** Distância pela rua, em km. */
  km: number;
  /** Tempo estimado de carro, em minutos. */
  min: number;
  /** Desenho da rota no mapa. */
  linha: Coordenada[];
};

export class ErroRota extends Error {}

/**
 * Rota de carro entre o embarque e o destino (Mapbox Directions).
 * O valor da corrida é calculado no servidor, que confere se essa rota é plausível.
 */
export async function tracarRota(
  origem: Coordenada,
  destino: Coordenada,
  token: string,
  sinal?: AbortSignal,
): Promise<Rota> {
  const pontos = `${origem[0]},${origem[1]};${destino[0]},${destino[1]}`;
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving/${pontos}` +
    `?geometries=geojson&overview=full&language=pt&access_token=${encodeURIComponent(token)}`;

  let resposta: Response;
  try {
    resposta = await fetch(url, { signal: sinal });
  } catch (erro) {
    if ((erro as Error).name === 'AbortError') throw erro;
    throw new ErroRota('Sem conexão para calcular a rota. Confira a internet e tente de novo.');
  }
  if (!resposta.ok) throw new ErroRota('Não foi possível calcular a rota agora. Tente de novo.');

  const corpo = (await resposta.json()) as {
    routes?: { distance: number; duration: number; geometry: { coordinates: Coordenada[] } }[];
  };
  const melhor = corpo.routes?.[0];
  if (!melhor) throw new ErroRota('Não achamos um caminho de carro entre esses dois pontos.');

  return {
    km: Math.round((melhor.distance / 1000) * 10) / 10,
    min: Math.max(1, Math.round(melhor.duration / 60)),
    linha: melhor.geometry.coordinates,
  };
}
