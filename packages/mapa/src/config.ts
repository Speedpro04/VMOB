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
 * Estilo escuro padrão da Mapbox. O PRD pede o mapa escuro puxado para o marinho da marca:
 * isso exige um estilo próprio no Mapbox Studio, ainda não criado.
 */
export const ESTILO_MAPA = 'mapbox://styles/mapbox/dark-v11';

/** Token público da Mapbox (`pk.`). Token secreto (`sk.`) nunca vai para o app. */
export function tokenValido(token: string | undefined): token is string {
  return typeof token === 'string' && token.startsWith('pk.');
}
