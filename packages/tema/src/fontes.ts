import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
} from '@expo-google-fonts/archivo';

/**
 * Archivo em três pesos. O teto da marca é 600, por isso não existe 700.
 * Carregue com `useFonts(fontesArchivo)` no layout raiz de cada app.
 */
export const fontesArchivo = {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
};

export type Peso = 'regular' | 'medium' | 'semibold';

/**
 * No React Native, uma fonte própria com `fontWeight` falha no Android.
 * Cada peso é uma família diferente.
 */
export const familiaPorPeso: Record<Peso, string> = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
};
