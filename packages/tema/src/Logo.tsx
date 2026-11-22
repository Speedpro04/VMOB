import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { tokens } from './tokens';

/** Proporção da logo oficial (1286 x 816). */
const PROPORCAO = 1286 / 816;

/**
 * Logo oficial da VMob (axos-design/brand/logos/vmob-logo-oficial.jpg), usada como está:
 * sem recorte, sem recolorir. A imagem traz o marinho da logo embutido; sobre o fundo `bg` do app
 * ela aparece como uma placa, com o raio de 5px da marca. Uma versão com fundo transparente
 * tiraria a placa.
 */
export function Logo({ largura = 220, style }: { largura?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={require('../assets/vmob-logo-oficial.jpg')}
      accessibilityRole="image"
      accessibilityLabel="VMob, Vale Mobilidade Urbana"
      resizeMode="contain"
      style={[{ width: largura, height: largura / PROPORCAO, borderRadius: tokens.radius.base }, style]}
    />
  );
}
