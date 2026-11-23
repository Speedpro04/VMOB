import { useWindowDimensions, type ViewStyle } from 'react-native';

import { tokens } from './tokens';

/**
 * Os três modos de tela do app (pedido do fundador em 22/11/2026). O app é pensado primeiro
 * para o celular, onde vai ser mais usado, e se ajusta ao tablet e ao computador.
 *
 *   celular     até 767px
 *   tablet      de 768px a 1139px
 *   computador  a partir de 1140px, com o conteúdo limitado a 1140px e centralizado
 */
export type ModoTela = 'celular' | 'tablet' | 'computador';

export const INICIO_TABLET = 768;
export const LARGURA_MAXIMA = 1140;

export function modoDaLargura(largura: number): ModoTela {
  if (largura >= LARGURA_MAXIMA) return 'computador';
  if (largura >= INICIO_TABLET) return 'tablet';
  return 'celular';
}

/** Modo atual da tela; muda sozinho quando a janela ou o aparelho gira. */
export function useModoTela(): ModoTela {
  return modoDaLargura(useWindowDimensions().width);
}

/** Margem lateral do conteúdo em cada modo: 16, 24 e 32px (espaços da marca). */
export const margemLateral: Record<ModoTela, number> = {
  celular: tokens.space.s4,
  tablet: tokens.space.s6,
  computador: tokens.space.s8,
};

/** Centraliza o bloco e o limita a 1140px. No celular e no tablet ocupa a largura toda. */
export const limiteDeLargura: ViewStyle = {
  width: '100%',
  maxWidth: LARGURA_MAXIMA,
  alignSelf: 'center',
};
