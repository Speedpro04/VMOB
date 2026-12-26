import { chamarFuncao, type RespostaDaFuncao } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

/** Saldo oficial do motorista no VMob Pay (guia do Pay, 5.7). */
export type Saldo = {
  saldo_cents: number;
  /** Saldo no limite negativo: corridas em dinheiro pausadas até o saldo voltar. */
  dinheiro_pausado: boolean;
  limite_negativo_cents: number;
};

/** Extrato do VMob Pay (guia do Pay, 5.8). */
export type Extrato = {
  abertura_cents: number;
  fechamento_cents: number;
  itens: { em: string; tipo: string; corrida: string | null; valor_cents: number }[];
};

/** Nomes dos lançamentos do Pay. Tipo novo aparece como "Outros" (guia do Pay, 5.8). */
export const NOME_DO_LANCAMENTO: Record<string, string> = {
  ride_settled: 'Corrida paga com Pix',
  extras_settled: 'Extras da corrida',
  cancel_fee_settled: 'Taxa de cancelamento ou de espera',
  // Taxa que ficou em aberto numa corrida sua e o passageiro pagou no Pix de uma corrida seguinte.
  ride_pix_received: 'Valor em aberto pago pelo passageiro',
  cash_debit: 'Taxa da VMob em corrida em dinheiro',
  refund: 'Estorno',
};

/** Chama o pay-app (Edge Function) com a sessão do motorista. Os segredos do Pay ficam no servidor. */
export function pedirAoPay<T>(corpo: Record<string, unknown>): Promise<RespostaDaFuncao<T>> {
  return chamarFuncao<T>(supabase, 'pay-app', corpo, 'Sem conexão com o VMob Pay agora. Tente de novo.');
}

/** Saldo e extrato dos últimos 7 dias, lidos juntos. */
export function useSaldoDoPay(vez: number) {
  const [saldo, setSaldo] = useState<Saldo | null>(null);
  const [extrato, setExtrato] = useState<Extrato | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const ler = useCallback(async () => {
    setCarregando(true);
    const ate = new Date();
    const de = new Date(ate.getTime() - 7 * 86_400_000);
    const [s, e] = await Promise.all([
      pedirAoPay<Saldo>({ acao: 'saldo' }),
      pedirAoPay<Extrato>({ acao: 'extrato', de: de.toISOString(), ate: ate.toISOString() }),
    ]);
    if (s.erro === null) setSaldo(s.dado);
    if (e.erro === null) setExtrato(e.dado);
    setErro(s.erro ?? e.erro);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void ler();
  }, [ler, vez]);

  return { saldo, extrato, erro, carregando };
}
