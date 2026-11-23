import { Text, type TextProps, type TextStyle } from 'react-native';

import { familiaPorPeso, type Peso } from './fontes';
import { tokens } from './tokens';

export type Variante = keyof typeof tokens.fontSize;

const pesoPorVariante: Record<Variante, Peso> = {
  display: 'semibold',
  titleL: 'semibold',
  titleM: 'semibold',
  titleS: 'semibold',
  bodyM: 'regular',
  bodyS: 'regular',
  labelM: 'medium',
  labelS: 'medium',
};

type Cor = 'text' | 'textMuted' | 'action' | 'onBrand' | 'danger' | 'success' | 'warning' | 'info';

export type TextoProps = TextProps & {
  variante?: Variante;
  cor?: Cor;
  /** Numerais tabulares, para dinheiro, distância e tempo. */
  tabular?: boolean;
  /** Troca o peso padrão da variante. O teto da marca é 600 (`semibold`). */
  peso?: Peso;
};

export function estiloTexto(variante: Variante, cor: Cor = 'text', tabular = false, peso?: Peso): TextStyle {
  return {
    fontFamily: familiaPorPeso[peso ?? pesoPorVariante[variante]],
    fontSize: tokens.fontSize[variante],
    lineHeight: tokens.lineHeight[variante],
    color: tokens.color[cor],
    fontVariant: tabular ? ['tabular-nums'] : undefined,
  };
}

export function Texto({ variante = 'bodyM', cor = 'text', tabular = false, peso, style, ...props }: TextoProps) {
  return <Text {...props} style={[estiloTexto(variante, cor, tabular, peso), style]} />;
}
