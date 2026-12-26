import { CAIXA_VALE, type Coordenada } from '@vmob/mapa';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type EstadoLocalizacao =
  | { tipo: 'buscando' }
  /** `precisao`: raio, em metros, em que a pessoa pode estar. */
  | { tipo: 'ok'; coordenada: Coordenada; precisao: number }
  /** A pessoa está fora das sete cidades da VMob. */
  | { tipo: 'fora-da-area'; coordenada: Coordenada }
  | { tipo: 'negada' }
  | { tipo: 'indisponivel' };

const LIMITE_MS = 10_000;

/** Quem volta para o app depois deste tempo pode estar em outro lugar: a localização é lida de novo. */
const VALE_POR_MS = 60_000;

/**
 * `maximumAge` e `timeout` vão direto para o navegador. Sem eles o expo-location aceita posição guardada de
 * qualquer idade, e o embarque podia sair do lugar onde o app foi aberto horas antes (26/12/2026).
 */
const OPCOES = {
  accuracy: Location.Accuracy.Balanced,
  maximumAge: 30_000,
  timeout: LIMITE_MS,
} as Location.LocationOptions;

export function dentroDoVale([lng, lat]: Coordenada): boolean {
  const [oeste, sul, leste, norte] = CAIXA_VALE;
  return lng >= oeste && lng <= leste && lat >= sul && lat <= norte;
}

async function lerLocalizacao(): Promise<EstadoLocalizacao> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { tipo: 'negada' };
    const posicao = await Promise.race([
      Location.getCurrentPositionAsync(OPCOES),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), LIMITE_MS)),
    ]);
    if (!posicao) return { tipo: 'indisponivel' };
    const coordenada: Coordenada = [posicao.coords.longitude, posicao.coords.latitude];
    return dentroDoVale(coordenada)
      ? { tipo: 'ok', coordenada, precisao: posicao.coords.accuracy ?? 0 }
      : { tipo: 'fora-da-area', coordenada };
  } catch {
    return { tipo: 'indisponivel' };
  }
}

/** Localização do aparelho: lida ao abrir o mapa e quando a pessoa volta para o app depois de um tempo fora. */
export function useLocalizacao() {
  const [estado, setEstado] = useState<EstadoLocalizacao>({ tipo: 'buscando' });
  const lidaEm = useRef(0);

  const buscar = useCallback(async () => {
    lidaEm.current = Date.now();
    setEstado({ tipo: 'buscando' });
    setEstado(await lerLocalizacao());
  }, []);

  useEffect(() => {
    void buscar();
    const volta = AppState.addEventListener('change', async (situacao) => {
      if (situacao !== 'active' || Date.now() - lidaEm.current < VALE_POR_MS) return;
      lidaEm.current = Date.now();
      const nova = await lerLocalizacao();
      // Se a leitura falhar na volta, a tela fica como estava.
      if (nova.tipo === 'ok' || nova.tipo === 'fora-da-area') setEstado(nova);
    });
    return () => volta.remove();
  }, [buscar]);

  return { estado, tentarDeNovo: buscar };
}
