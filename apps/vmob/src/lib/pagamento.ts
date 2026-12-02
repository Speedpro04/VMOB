import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

export type FormaDePagamento = 'pix' | 'cash';

/** O que o servidor diz que esta conta pode usar agora (função formas_de_pagamento). */
export type Formas = {
  ativo: boolean;
  pix: boolean;
  dinheiro: boolean;
  /** Conta do piloto do pagamento: corridas com preço de teste. */
  piloto: boolean;
  preco_de_teste_cents: number | null;
};

const DESLIGADO: Formas = { ativo: false, pix: false, dinheiro: false, piloto: false, preco_de_teste_cents: null };

/** Formas de pagamento da conta. Se o servidor não responder, o pedido segue como antes (sem forma). */
export function useFormasDePagamento(ativo: boolean) {
  const [formas, setFormas] = useState<Formas | undefined>(undefined);
  useEffect(() => {
    if (!ativo) return;
    let vale = true;
    supabase.rpc('formas_de_pagamento').then(({ data, error }) => {
      if (vale) setFormas(error || !data ? DESLIGADO : (data as Formas));
    });
    return () => {
      vale = false;
    };
  }, [ativo]);
  return formas;
}

/** Estado do pagamento que o app mostra (resumo do pay-app; o resto fica no servidor). */
export type EstadoDoPagamento = {
  status_corrida?: string;
  pay_status: 'pending' | 'held' | 'open' | 'settled' | 'cash_debited' | 'expired' | 'cancelled' | 'refunded' | 'partially_refunded' | 'failed' | null;
  forma: FormaDePagamento | null;
  preco_cents: number;
  pendencias_cents: number;
  total_cents: number;
  final_cents: number;
  devolvido_cents: number;
  pix: { copia_e_cola: string | null; vence_em: string } | null;
};

export type Pendencias = {
  total_cents: number;
  pode_dinheiro: boolean;
  itens: { corrida: string; tipo: string; valor_cents: number; em: string }[];
};

type Resposta<T> = { dado: T; erro: null } | { dado: null; erro: string; codigo: string | null };

/** Chama o pay-app (Edge Function) com a sessão do usuário. Os segredos do Pay nunca passam pelo app. */
export async function pedirAoPay<T>(corpo: Record<string, unknown>): Promise<Resposta<T>> {
  const { data, error } = await supabase.functions.invoke('pay-app', { body: corpo });
  if (!error) return { dado: data as T, erro: null };
  let codigo: string | null = null;
  let mensagem = 'Sem conexão com o pagamento agora. Tente de novo.';
  if (error instanceof FunctionsHttpError) {
    const j = await error.context.json().catch(() => null) as { erro?: string; mensagem?: string } | null;
    codigo = j?.erro ?? null;
    if (j?.mensagem) mensagem = j.mensagem;
  }
  return { dado: null, erro: mensagem, codigo };
}

/** Segundos que faltam até a hora dada, pelo relógio do aparelho (só para mostrar). */
export function segundosAte(iso: string, agora = Date.now()): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - agora) / 1000));
}

export function formatarRelogio(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
