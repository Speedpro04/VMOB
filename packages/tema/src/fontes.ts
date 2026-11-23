import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';

/**
 * Inter em três pesos, em todo o sistema (decisão do fundador em 23/11/2026; antes era Archivo).
 * Vai dentro do app, então é igual no Android, no iPhone e no navegador. O teto da marca é 600,
 * por isso não existe 700. Carregue com `useFonts(fontesDaMarca)` no layout raiz de cada app.
 */
export const fontesDaMarca = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
};

export type Peso = 'regular' | 'medium' | 'semibold';

/**
 * No React Native, uma fonte própria com `fontWeight` falha no Android.
 * Cada peso é uma família diferente.
 */
export const familiaPorPeso: Record<Peso, string> = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
};
