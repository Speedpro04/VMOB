import type { ImageProps } from 'react-native';

type Imagem = Pick<ImageProps, 'source' | 'defaultSource'>;

/** Logo transparente de cada app, dentro do pacote (Android e iPhone). */
export const imagensDaLogo: Record<'passageiro' | 'motorista', Imagem> = {
  passageiro: { source: require('../assets/vmob-passageiro-transparente.png') },
  motorista: { source: require('../assets/vmob-motorista-transparente.png') },
};
