/** Longitude e latitude, nessa ordem (padrão da Mapbox e do GeoJSON). */
export type Coordenada = [longitude: number, latitude: number];

/** Centro de Taubaté, cidade do piloto. Ponto de partida quando não há localização. */
export const CENTRO_TAUBATE: Coordenada = [-45.5559, -23.0264];

/**
 * Caixa que cobre as sete cidades da VMob, de Jacareí a Guaratinguetá.
 * A busca de endereços fica restrita a ela.
 */
export const CAIXA_VALE: [oeste: number, sul: number, leste: number, norte: number] = [-46.1, -23.45, -45.05, -22.65];

/**
 * Estilo claro padrão da Mapbox, para casar com o centro gelo do VMob (passageiro),
 * definido pelo fundador em 23/11/2026. O PRD pedia o mapa escuro puxado para o marinho; um
 * estilo próprio no Mapbox Studio, com as cores da marca, ainda não foi criado.
 */
export const ESTILO_MAPA = 'mapbox://styles/mapbox/light-v11';

/** Estilo escuro, para o centro grafite do VMob Driver (menos ofuscante à noite). */
export const ESTILO_MAPA_ESCURO = 'mapbox://styles/mapbox/dark-v11';

/** Token público da Mapbox (`pk.`). Token secreto (`sk.`) nunca vai para o app. */
export function tokenValido(token: string | undefined): token is string {
  return typeof token === 'string' && token.startsWith('pk.');
}

/** Distância em linha reta, em metros. Boa para distâncias dentro do Vale. */
export function metrosEntre([lngA, latA]: Coordenada, [lngB, latB]: Coordenada): number {
  const rad = Math.PI / 180;
  const x = (lngB - lngA) * rad * Math.cos(((latA + latB) / 2) * rad);
  const y = (latB - latA) * rad;
  return Math.hypot(x, y) * 6_371_000;
}
