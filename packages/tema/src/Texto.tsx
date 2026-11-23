import { Text, type TextProps, type TextStyle } from 'react-native';

import { familiaPorPeso, type Peso } from './fontes';
import { tokens } from './tokens';
import { type Paleta, paletas, usePaleta } from './zona';

export type Variante = keyof typeof tokens.fontSize;

const pesoPorVariante: Record<Variante, Peso> = {
  display: 'semibold',
  titleL: 'semibold',
  titleM: 'semibold',
  titleS: 'semibold',
  // Um nível a mais de peso desde 23/11/2026 (pedido do fundador); 600 é o teto da marca.
  bodyM: 'medium',
  bodyS: 'medium',
  labelM: 'semibold',
  labelS: 'semibold',
};

export type Cor = 'text' | 'textMuted' | 'action' | 'onBrand' | 'danger' | 'success' | 'warning' | 'info';

export type TextoProps = TextProps & {
  variante?: Variante;
  cor?: Cor;
  /** Numerais tabulares, para dinheiro, distância e tempo. */
  tabular?: boolean;
  /** Troca o peso padrão da variante. O teto da marca é 600 (`semibold`). */
  peso?: Peso;
};

/** Cor do texto na paleta da zona. `action` vira o laranja de texto da zona; `onBrand` é o texto sobre o botão laranja. */
export function corDoTexto(cor: Cor, paleta: Paleta): string {
  if (cor === 'onBrand') return tokens.color.onBrand;
  if (cor === 'action') return paleta.acaoTexto;
  return paleta[cor];
}

export function estiloTexto(
  variante: Variante,
  cor: Cor = 'text',
  tabular = false,
  peso?: Peso,
  paleta: Paleta = paletas.escura,
): TextStyle {
  return {
    fontFamily: familiaPorPeso[peso ?? pesoPorVariante[variante]],
    fontSize: tokens.fontSize[variante],
    lineHeight: tokens.lineHeight[variante],
    color: corDoTexto(cor, paleta),
    fontVariant: tabular ? ['tabular-nums'] : undefined,
  };
}

export function Texto({ variante = 'bodyM', cor = 'text', tabular = false, peso, style, ...props }: TextoProps) {
  const paleta = usePaleta();
  return <Text {...props} style={[estiloTexto(variante, cor, tabular, peso, paleta), style]} />;
}
