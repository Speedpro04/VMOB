import type { Coordenada } from '@vmob/mapa';
import { mensagemDeErro, useSessao } from '@vmob/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

export type StatusCorrida = 'awaiting_payment' | 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';

export type CorridaDoPassageiro = {
  id: string;
  status: StatusCorrida;
  preco_cents: number | null;
  faixa: string | null;
  km: number | null;
  min: number | null;
  origem: string | null;
  destino: string | null;
  origem_coord: Coordenada | null;
  destino_coord: Coordenada | null;
  pedida_em: string;
  aceita_em: string | null;
  /** Motorista avisou que chegou ao embarque. */
  chegou_em: string | null;
  iniciada_em: string | null;
  terminada_em: string | null;
  motivo_cancelamento: string | null;
  cancelada_por: 'passenger' | 'driver' | 'system' | null;
  /** Forma escolhida no pedido; vazio quando o pagamento pelo VMob Pay não vale para a conta. */
  pagamento: 'pix' | 'cash' | null;
  pagamento_status: string | null;
  /** Taxa que o servidor calculou ao encerrar (cancelamento, não comparecimento e espera). */
  taxa_cents?: number | null;
  motorista: { id: string; nome: string; modelo: string | null; cor: string | null; placa: string | null } | null;
  avaliou: boolean;
  /** Hora do servidor na leitura: prazos são contados por ela, não pelo relógio do celular. */
  agora: string;
};

const FINAIS: StatusCorrida[] = ['completed', 'cancelled'];
const INTERVALO_MS = 5000;

/** Ainda vai mudar: corrida em andamento, ou cancelada com o Pix guardado, que a devolução tira daí. */
function aindaMuda(corrida: CorridaDoPassageiro): boolean {
  if (!FINAIS.includes(corrida.status)) return true;
  return corrida.status === 'cancelled' && corrida.pagamento === 'pix' && corrida.pagamento_status === 'held';
}

/** Acompanha a corrida lendo o servidor a cada 5 segundos enquanto ela ainda pode mudar. */
export function useAcompanhamento(id: string | undefined) {
  const [corrida, setCorrida] = useState<CorridaDoPassageiro | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  const ler = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase.rpc('minha_corrida', { p_corrida: id });
    if (error) setErro(mensagemDeErro(error));
    else {
      setErro(null);
      setCorrida(data as CorridaDoPassageiro);
    }
  }, [id]);

  useEffect(() => {
    void ler();
  }, [ler, vez]);

  const acompanhar = !!corrida && aindaMuda(corrida);
  useEffect(() => {
    if (!acompanhar) return;
    const relogio = setInterval(() => void ler(), INTERVALO_MS);
    // Voltou do app do banco ou de outra aba: lê na hora, sem esperar o próximo intervalo.
    const volta = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void ler();
    });
    return () => {
      clearInterval(relogio);
      volta.remove();
    };
  }, [acompanhar, ler]);

  // Sempre a mesma função: se ela mudasse a cada leitura, a tela do Pix pediria a cobrança de novo
  // a cada 5 segundos e jogaria fora a resposta que ainda estava a caminho (26/12/2026).
  const recarregar = useCallback(() => setVez((n) => n + 1), []);

  return { corrida, erro, recarregar };
}

/** Corridas concluídas que o passageiro preferiu avaliar depois, nesta abertura do app. */
export const avaliacoesAdiadas = new Set<string>();

/**
 * Corrida que o passageiro já tem: em andamento, ou a última sem avaliação. Pergunta ao abrir a tela, ao
 * voltar para ela e ao voltar para a aba, porque a corrida pode ter sido pedida em outro aparelho.
 */
export function useCorridaAtual(): string | null {
  const uid = useSessao(supabase)?.user.id;
  const [atual, setAtual] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let ativo = true;
      const perguntar = () => {
        void supabase.rpc('minha_corrida_atual').then(({ data }) => {
          if (ativo) setAtual((data as string | null) ?? null);
        });
      };
      perguntar();
      const volta = AppState.addEventListener('change', (estado) => {
        if (estado === 'active') perguntar();
      });
      return () => {
        ativo = false;
        volta.remove();
      };
    }, [uid]),
  );

  return atual && !avaliacoesAdiadas.has(atual) ? atual : null;
}
