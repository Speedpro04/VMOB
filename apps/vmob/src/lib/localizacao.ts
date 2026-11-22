import { CAIXA_VALE, type Coordenada } from '@vmob/mapa';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

export type EstadoLocalizacao =
  | { tipo: 'buscando' }
  | { tipo: 'ok'; coordenada: Coordenada }
  /** A pessoa está fora das sete cidades da VMob. */
  | { tipo: 'fora-da-area'; coordenada: Coordenada }
  | { tipo: 'negada' }
  | { tipo: 'indisponivel' };

const LIMITE_MS = 10_000;

export function dentroDoVale([lng, lat]: Coordenada): boolean {
  const [oeste, sul, leste, norte] = CAIXA_VALE;
  return lng >= oeste && lng <= leste && lat >= sul && lat <= norte;
}

/** Localização do aparelho, pedida uma vez ao abrir o mapa. */
export function useLocalizacao() {
  const [estado, setEstado] = useState<EstadoLocalizacao>({ tipo: 'buscando' });

  const buscar = useCallback(async () => {
    setEstado({ tipo: 'buscando' });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setEstado({ tipo: 'negada' });
        return;
      }
      const posicao = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), LIMITE_MS)),
      ]);
      if (!posicao) {
        setEstado({ tipo: 'indisponivel' });
        return;
      }
      const coordenada: Coordenada = [posicao.coords.longitude, posicao.coords.latitude];
      setEstado(dentroDoVale(coordenada) ? { tipo: 'ok', coordenada } : { tipo: 'fora-da-area', coordenada });
    } catch {
      setEstado({ tipo: 'indisponivel' });
    }
  }, []);

  useEffect(() => {
    void buscar();
  }, [buscar]);

  return { estado, tentarDeNovo: buscar };
}
