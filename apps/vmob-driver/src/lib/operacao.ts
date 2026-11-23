import { mensagemDeErro } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

export type CorridaDisponivel = {
  id: string;
  passageiro: string | null;
  origem: string | null;
  destino: string | null;
  km: number | null;
  min: number | null;
  preco_cents: number;
  /** Estimativa de 75% (PRD 3.1). O repasse oficial é do VMob Pay. */
  parte_cents: number;
  pedida_em: string;
};

export type CorridaDoMotorista = Omit<CorridaDisponivel, 'pedida_em'> & {
  status: 'accepted' | 'in_progress';
  origem_coord: [number, number] | null;
  destino_coord: [number, number] | null;
  aceita_em: string | null;
  iniciada_em: string | null;
  agora: string;
};

const INTERVALO_MS = 5000;

/**
 * Mensagens do servidor para o motorista, sem o prefixo técnico.
 * As regras da jornada já chegam em português, com o horário de liberação.
 */
export function mensagemDaOperacao(erro: unknown): string {
  const texto = (erro as { message?: string } | null)?.message ?? '';
  const jornada = /^jornada: (.*)$/.exec(texto);
  if (jornada) return `Pela sua jornada: ${jornada[1]}.`;
  if (/bloqueada/.test(texto)) return 'A VMob ainda não opera na sua cidade.';
  if (/já foi aceita|cancelada/.test(texto)) return 'Essa corrida já foi aceita por outro motorista ou cancelada.';
  if (/outra cidade|não está disponível/.test(texto)) return 'Essa corrida não está disponível para você.';
  if (/termine a corrida/.test(texto)) return 'Termine a corrida antes de ficar offline.';
  if (/online para aceitar/.test(texto)) return 'Fique online para aceitar corridas.';
  return mensagemDeErro(erro);
}

/** Lê uma função do banco a cada 5 segundos enquanto `ativo`. */
function useLeituraPeriodica<T>(funcao: 'corridas_disponiveis' | 'minha_corrida_motorista', ativo: boolean) {
  const [dado, setDado] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregou, setCarregou] = useState(false);

  const ler = useCallback(async () => {
    const { data, error } = await supabase.rpc(funcao);
    if (error) setErro(mensagemDaOperacao(error));
    else {
      setErro(null);
      setDado(data as T);
    }
    setCarregou(true);
  }, [funcao]);

  useEffect(() => {
    if (!ativo) return;
    void ler();
    const relogio = setInterval(() => void ler(), INTERVALO_MS);
    return () => clearInterval(relogio);
  }, [ativo, ler]);

  return { dado, erro, carregou, ler };
}

export function useCorridasDisponiveis(online: boolean) {
  return useLeituraPeriodica<CorridaDisponivel[]>('corridas_disponiveis', online);
}

export function useCorridaDoMotorista(ativo = true) {
  return useLeituraPeriodica<CorridaDoMotorista | null>('minha_corrida_motorista', ativo);
}

/** Abre a rota no Google Maps (ou no app de mapas do celular) até o ponto. */
export function urlDaRota(coord: [number, number] | null, endereco: string | null): string | null {
  if (coord) return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${coord[1]},${coord[0]}`;
  if (endereco) return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(endereco)}`;
  return null;
}
