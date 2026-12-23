import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { type ModoTela, useModoTela } from './layout';
import { useZonaCentral } from './zona';

/** Proporção da logo oficial, já sem respiro em volta (1330 x 920). */
export const PROPORCAO_LOGO = 1330 / 920;

/** Largura padrão da logo em cada modo: 60px a mais fora do celular (pedido do fundador, 22/11/2026). */
const LARGURA_POR_MODO: Record<ModoTela, number> = {
  celular: 220,
  tablet: 280,
  computador: 280,
};

/**
 * Logo oficial de cada app (fundador, 22/12/2026): "Passageiro" no VMob e "Motorista" no VMob Driver.
 * Gerada dos vetores axos-design/brand/logos/vmob-passageiro.svg e vmob-motorista.svg, sem o fundo azul
 * e sem o respiro em volta; traço e cores são os do original. Vai sempre sobre o azul da marca (`bg`).
 */
export function Logo({ largura, style }: { largura?: number; style?: StyleProp<ImageStyle> }) {
  const modo = useModoTela();
  const motorista = useZonaCentral() === 'escura';
  const final = largura ?? LARGURA_POR_MODO[modo];
  return (
    <Image
      source={
        motorista
          ? require('../assets/vmob-motorista-transparente.png')
          : require('../assets/vmob-passageiro-transparente.png')
      }
      accessibilityRole="image"
      accessibilityLabel={`VMob, Vale Mobilidade Urbana, ${motorista ? 'motorista' : 'passageiro'}`}
      resizeMode="contain"
      style={[{ width: final, height: final / PROPORCAO_LOGO }, style]}
    />
  );
}
