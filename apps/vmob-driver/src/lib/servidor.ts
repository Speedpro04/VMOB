import { mensagemDeErro } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

export type Jornada = {
  agora: string;
  status: 'offline' | 'online' | 'on_ride';
  segundos_24h: number;
  limite_segundos: number;
  dias_seguidos: number;
  bloqueio: 'nenhum' | 'limite_diario' | 'descanso' | 'folga';
  liberado_em: string | null;
  alertas: ('dez_horas' | 'onze_e_meia' | 'programar_folga')[];
};

export type Ganhos = {
  agora: string;
  hoje: { corridas: number; valor_cents: number };
  semana: { corridas: number; valor_cents: number };
};

type Estado<T> = {
  dado: T | null;
  carregando: boolean;
  /** Falha da última leitura. Se já havia dado, ele continua na tela. */
  erro: string | null;
  recarregar: () => void;
};

/**
 * Lê uma função do banco que já devolve tudo calculado pelo servidor.
 * Sem conexão, mantém o último dado recebido e não conta tempo no celular (PRD 5.4).
 */
function useLeitura<T>(funcao: 'minha_jornada' | 'meus_ganhos'): Estado<T> {
  const [dado, setDado] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    supabase.rpc(funcao).then(({ data, error }) => {
      if (!ativo) return;
      if (error) setErro(mensagemDeErro(error));
      else {
        setDado(data as T);
        setErro(null);
      }
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
  }, [funcao, vez]);

  const recarregar = useCallback(() => setVez((n) => n + 1), []);
  return { dado, carregando, erro, recarregar };
}

export function useJornada() {
  return useLeitura<Jornada>('minha_jornada');
}

export function useGanhos() {
  return useLeitura<Ganhos>('meus_ganhos');
}
