import { type Coordenada, ErroRota, type Lugar, type Rota, tracarRota } from '@vmob/mapa';
import { mensagemDeErro } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { MAPBOX_TOKEN } from './mapbox';
import { supabase } from './supabase';

export type Cotacao = {
  preco_cents: number;
  faixa: 'chuva' | 'curta' | 'padrao' | 'longa' | 'madrugada';
  /** Chuva medida agora perto do embarque (Open-Meteo). */
  chuva: boolean;
  km_cents: number;
  minuto_cents: number;
  km: number;
  min: number;
  cotado_em: string;
  /** Conta do piloto do pagamento: preço de teste fixado pelo servidor. */
  teste?: boolean;
};

/** Como cada faixa aparece no texto do valor (decisão do fundador, 23/11/2026). */
export const NOME_DA_FAIXA: Record<Cotacao['faixa'], string> = {
  chuva: 'com chuva agora',
  curta: 'em corridas de até 3 km',
  padrao: 'em corridas de 3 a 15 km',
  longa: 'em corridas acima de 15 km',
  madrugada: 'na madrugada (0h às 5h)',
};

type Estado =
  | { tipo: 'vazio' }
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; rota: Rota; cotacao: Cotacao }
  | { tipo: 'erro'; mensagem: string };

/**
 * Rota de carro (Mapbox) e valor da corrida (servidor) para o embarque e o destino escolhidos.
 * O servidor recalcula tudo de novo no pedido: o app nunca define o preço.
 */
export function useCotacao(origem: Lugar | null, destino: Lugar | null) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'vazio' });
  const [vez, setVez] = useState(0);
  const a: Coordenada | undefined = origem?.coordenada;
  const b: Coordenada | undefined = destino?.coordenada;

  useEffect(() => {
    if (!a || !b || !MAPBOX_TOKEN) {
      setEstado({ tipo: 'vazio' });
      return;
    }
    const controle = new AbortController();
    setEstado({ tipo: 'carregando' });
    (async () => {
      try {
        const rota = await tracarRota(a, b, MAPBOX_TOKEN!, controle.signal);
        const { data, error } = await supabase.rpc('cotar_corrida', {
          p_origem_lat: a[1],
          p_origem_lng: a[0],
          p_destino_lat: b[1],
          p_destino_lng: b[0],
          p_km: rota.km,
          p_min: rota.min,
        });
        if (controle.signal.aborted) return;
        if (error) setEstado({ tipo: 'erro', mensagem: mensagemDaCotacao(error) });
        else setEstado({ tipo: 'pronto', rota, cotacao: data as Cotacao });
      } catch (erro) {
        if (controle.signal.aborted) return;
        setEstado({
          tipo: 'erro',
          mensagem: erro instanceof ErroRota ? erro.message : 'Não foi possível calcular o valor agora. Tente de novo.',
        });
      }
    })();
    return () => controle.abort();
    // As coordenadas mudam só quando o lugar muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.[0], a?.[1], b?.[0], b?.[1], vez]);

  const tentarDeNovo = useCallback(() => setVez((n) => n + 1), []);
  return { estado, tentarDeNovo };
}

/** Mensagens do servidor sobre a corrida, em português e sem jargão. */
export function mensagemDaCotacao(erro: unknown): string {
  const texto = (erro as { message?: string } | null)?.message ?? '';
  if (/muito perto/.test(texto)) return 'O destino está muito perto do embarque. Escolha outro destino.';
  if (/rota inválida|tempo de rota/.test(texto)) return 'Não conseguimos conferir essa rota. Tente escolher o destino de novo.';
  if (/bloqueada/.test(texto)) return 'A VMob ainda não opera na cidade desse embarque.';
  if (/fora das cidades/.test(texto)) return 'Esse embarque fica fora das cidades da VMob.';
  if (/em andamento/.test(texto)) return 'Você já tem uma corrida em andamento.';
  // Pagamento (piloto do VMob Pay, 02/12/2026): antes caíam na mensagem genérica.
  if (/escolha a forma de pagamento/.test(texto)) {
    return 'Escolha Pix ou dinheiro antes de confirmar. Se a opção não aparecer, feche e abra o app de novo.';
  }
  if (/forma de pagamento não está disponível/.test(texto)) return 'Essa forma de pagamento não está disponível agora. Escolha outra.';
  if (/pendência/.test(texto)) return 'Você tem uma pendência: pague esta corrida por Pix.';
  if (/não pode pedir corridas/.test(texto)) return 'Sua conta não pode pedir corridas agora. Fale com o suporte.';
  if (/cadastro/.test(texto)) return 'Complete seu cadastro (nome, celular e data de nascimento) antes de pedir corrida.';
  return mensagemDeErro(erro);
}
