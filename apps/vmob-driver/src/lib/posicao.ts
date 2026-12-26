import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

/** De quanto em quanto tempo a posição vai para o servidor enquanto o motorista trabalha. */
const INTERVALO_MS = 30_000;

export type EstadoPosicao = 'desligada' | 'enviando' | 'sem-permissao' | 'indisponivel';

/**
 * Envia a posição do motorista ao servidor enquanto ele está online ou em corrida.
 * O servidor usa só a última posição, para mostrar as corridas com embarque perto
 * (até 10 km). Offline, nada é enviado.
 */
export function useEnviarPosicao(trabalhando: boolean): { estado: EstadoPosicao; coordenada: [number, number] | null } {
  const [estado, setEstado] = useState<EstadoPosicao>('desligada');
  const [coordenada, setCoordenada] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (!trabalhando) {
      setEstado('desligada');
      return;
    }
    let ativo = true;

    async function enviar() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!ativo) return;
        if (status !== 'granted') {
          setEstado('sem-permissao');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!ativo) return;
        setCoordenada([pos.coords.longitude, pos.coords.latitude]);
        const { error } = await supabase.rpc('informar_localizacao', {
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
        });
        setEstado(error ? 'indisponivel' : 'enviando');
      } catch {
        if (ativo) setEstado('indisponivel');
      }
    }

    void enviar();
    const relogio = setInterval(() => void enviar(), INTERVALO_MS);
    // Com o app em segundo plano a posição envelhece: manda uma nova assim que o motorista volta.
    const volta = AppState.addEventListener('change', (situacao) => {
      if (situacao === 'active') void enviar();
    });
    return () => {
      ativo = false;
      clearInterval(relogio);
      volta.remove();
    };
  }, [trabalhando]);

  return { estado, coordenada };
}
