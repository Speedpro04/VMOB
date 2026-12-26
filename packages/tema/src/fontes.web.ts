import type { Peso } from './fontes';

/**
 * No navegador, a Inter é a mesma, só com o alfabeto latino: 25 KB por peso em vez de 165 KB. Os arquivos
 * ficam em `public/marca` de cada app e são pedidos no `public/index.html`, junto com a página. Por isso
 * não há o que carregar aqui, e o app aparece sem esperar pela letra (26/12/2026).
 */
export const fontesDaMarca = {};

/** Enquanto a Inter não chega, o texto sai na Arial ou na letra do aparelho. */
export const familiaPorPeso: Record<Peso, string> = {
  regular: 'Inter_400Regular, Arial, sans-serif',
  medium: 'Inter_500Medium, Arial, sans-serif',
  semibold: 'Inter_600SemiBold, Arial, sans-serif',
};
