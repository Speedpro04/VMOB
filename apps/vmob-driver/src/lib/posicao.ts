import { type Coordenada, metrosEntre } from '@vmob/mapa';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

/** De quanto em quanto tempo a posição vai para o servidor enquanto o motorista trabalha. */
const INTERVALO_MS = 30_000;

/** Envio sem resposta depois deste tempo não segura mais o próximo. */
const PRAZO_MS = 60_000;

/** Com o carro parado o GPS oscila alguns metros: o mapa e a rota só mudam a partir desta distância. */
const PASSO_M = 100;

/** Por quanto tempo a última posição ainda vale no servidor (`corrida_ao_alcance`). */
const VALIDADE_MS = 120_000;

/**
 * `maximumAge` e `timeout` vão direto para o navegador. Sem eles o expo-location aceita posição guardada de
 * qualquer idade: o motorista andava e o servidor seguia recebendo o lugar onde o app abriu (26/12/2026).
 */
const OPCOES = {
  accuracy: Location.Accuracy.Balanced,
  maximumAge: 10_000,
  timeout: PRAZO_MS,
} as Location.LocationOptions;

export type EstadoPosicao = 'desligada' | 'enviando' | 'sem-permissao' | 'indisponivel';

/**
 * Envia a posição do motorista ao servidor enquanto ele está online ou em corrida.
 * O servidor usa só a última posição, para mostrar as corridas com embarque perto
 * (até 10 km). Offline, nada é enviado.
 */
export function useEnviarPosicao(trabalhando: boolean): { estado: EstadoPosicao; coordenada: Coordenada | null } {
  const [estado, setEstado] = useState<EstadoPosicao>('desligada');
  const [coordenada, setCoordenada] = useState<Coordenada | null>(null);

  useEffect(() => {
    if (!trabalhando) {
      setEstado('desligada');
      return;
    }
    let ativo = true;
    let comecou: number | null = null;
    let ultimoEnvio = 0;

    async function enviar() {
      // Um envio por vez. Com a tela escondida o navegador só responde na volta: cada intervalo deixava mais um
      // pedido na fila e todos saíam juntos (26 em 2 segundos no teste de 26/12/2026).
      if (comecou !== null && (AppState.currentState !== 'active' || Date.now() - comecou < PRAZO_MS)) return;
      const este = Date.now();
      comecou = este;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!ativo) return;
        if (status !== 'granted') {
          setEstado('sem-permissao');
          return;
        }
        const pos = await Location.getCurrentPositionAsync(OPCOES);
        if (!ativo) return;
        const aqui: Coordenada = [pos.coords.longitude, pos.coords.latitude];
        setCoordenada((antes) => (antes && metrosEntre(antes, aqui) < PASSO_M ? antes : aqui));
        const { error } = await supabase.rpc('informar_localizacao', {
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
        });
        if (error) throw error;
        ultimoEnvio = Date.now();
        if (ativo) setEstado('enviando');
      } catch {
        // Uma falha solta não muda a tela enquanto a última posição ainda vale no servidor.
        if (ativo && Date.now() - ultimoEnvio > VALIDADE_MS) setEstado('indisponivel');
      } finally {
        if (comecou === este) comecou = null;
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
