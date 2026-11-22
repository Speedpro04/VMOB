import type { Lugar } from '@vmob/mapa';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

/** Id do embarque preenchido pela localização do aparelho. */
export const ID_MINHA_LOCALIZACAO = 'minha-localizacao';

type Corrida = {
  origem: Lugar | null;
  destino: Lugar | null;
  definirOrigem: (lugar: Lugar | null) => void;
  definirDestino: (lugar: Lugar | null) => void;
};

const Contexto = createContext<Corrida | null>(null);

/** Embarque e destino da corrida que o passageiro está montando. Fica só na memória do app. */
export function CorridaProvider({ children }: { children: ReactNode }) {
  const [origem, definirOrigem] = useState<Lugar | null>(null);
  const [destino, definirDestino] = useState<Lugar | null>(null);
  const valor = useMemo(() => ({ origem, destino, definirOrigem, definirDestino }), [origem, destino]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCorrida(): Corrida {
  const corrida = useContext(Contexto);
  if (!corrida) throw new Error('useCorrida precisa estar dentro de CorridaProvider.');
  return corrida;
}
