import { Image, type ImageStyle, type StyleProp } from 'react-native';

/** Proporção da logo oficial (1286 x 816). */
const PROPORCAO = 1286 / 816;

/**
 * Logo oficial da VMob (axos-design/brand/logos/vmob-logo-oficial.jpg), usada como está:
 * sem recorte, sem recolorir. O fundo marinho da imagem casa com o fundo do app.
 */
export function Logo({ largura = 220, style }: { largura?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={require('../assets/vmob-logo-oficial.jpg')}
      accessibilityRole="image"
      accessibilityLabel="VMob, Vale Mobilidade Urbana"
      resizeMode="contain"
      style={[{ width: largura, height: largura / PROPORCAO }, style]}
    />
  );
}
