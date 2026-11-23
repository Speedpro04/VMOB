import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { type ModoTela, useModoTela } from './layout';

/** Proporção da logo oficial (1286 x 816). */
const PROPORCAO = 1286 / 816;

/** Largura padrão da logo em cada modo: 60px a mais fora do celular (pedido do fundador, 22/11/2026). */
const LARGURA_POR_MODO: Record<ModoTela, number> = {
  celular: 220,
  tablet: 280,
  computador: 280,
};

/**
 * Logo oficial da VMob com fundo transparente (axos-design/brand/logos/vmob-logo-oficial-transparente.png).
 * É o JPEG oficial sem o marinho de fundo: traço e cores vêm do original, sem redesenho nem recoloração.
 * Assim a logo assenta em qualquer fundo do app sem formar placa.
 */
export function Logo({ largura, style }: { largura?: number; style?: StyleProp<ImageStyle> }) {
  const modo = useModoTela();
  const final = largura ?? LARGURA_POR_MODO[modo];
  return (
    <Image
      source={require('../assets/vmob-logo-oficial-transparente.png')}
      accessibilityRole="image"
      accessibilityLabel="VMob, Vale Mobilidade Urbana"
      resizeMode="contain"
      style={[{ width: final, height: final / PROPORCAO }, style]}
    />
  );
}
