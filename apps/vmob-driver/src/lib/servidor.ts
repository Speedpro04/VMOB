import { mensagemDeErro } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

export type Jornada = {
  agora: string;
  status: 'offline' | 'online' | 'on_ride';
  segundos_24h: number;
  limite_segundos: number;
  dias_seguidos: number;
  bloqueio: 'nenhum' | 'limite_diario' | 'descanso' | 'folga' | 'folga_escolhida';
  liberado_em: string | null;
  alertas: ('dez_horas' | 'onze_e_meia' | 'programar_folga')[];
};

/** `parte_cents`: os 75% do motorista, somados corrida por corrida no servidor. */
type GanhosDoPeriodo = { corridas: number; valor_cents: number; parte_cents?: number };

export type Ganhos = {
  agora: string;
  hoje: GanhosDoPeriodo;
  semana: GanhosDoPeriodo;
};

/** Semana de segunda a domingo e a folga escolhida (fundador, 25/11/2026). Datas em AAAA-MM-DD. */
export type Semana = {
  agora: string;
  semana: string;
  segundos_hoje: number;
  segundos_semana: number;
  dias_trabalhados: string[];
  folga: { dia: string; escolhida_por: 'driver' | 'system' } | null;
  escolha: {
    semana: string;
    prazo: string;
    escolhido: string | null;
    escolhida_por: 'driver' | 'system' | null;
    opcoes: { dia: string; livre: boolean }[];
  };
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
function useLeitura<T>(funcao: 'minha_jornada' | 'meus_ganhos' | 'minha_semana'): Estado<T> {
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

export function useSemana() {
  return useLeitura<Semana>('minha_semana');
}

/** Escolhe ou troca a folga da semana aberta. O servidor confere prazo e vagas da cidade. */
export async function escolherFolga(dia: string): Promise<{ dado: Semana | null; erro: string | null }> {
  const { data, error } = await supabase.rpc('escolher_folga', { p_dia: dia });
  if (error) {
    // As regras da folga já chegam em português: só tira o prefixo técnico.
    const folga = /^folga: (.*)$/.exec(error.message ?? '');
    return { dado: null, erro: folga ? `${folga[1].charAt(0).toUpperCase()}${folga[1].slice(1)}.` : mensagemDeErro(error) };
  }
  return { dado: data as Semana, erro: null };
}
