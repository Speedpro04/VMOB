import { formatarReais, mensagemDeErro } from '@vmob/supabase';
import { Aviso, Botao, Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';

import type { CorridaDoPassageiro } from '../lib/acompanhamento';
import { type EstadoDoPagamento, formatarRelogio, pedirAoPay, segundosAte } from '../lib/pagamento';
import { supabase } from '../lib/supabase';
import { QrPix } from './QrPix';

/** Consulta ao Pay enquanto o Pix não é pago (guia do Pay, 9.1: de 3 a 5 segundos). */
const CONSULTA_MS = 4000;
const FINAIS_SEM_PAGAMENTO = ['expired', 'cancelled', 'failed'];

/**
 * Corrida esperando o pagamento: abre a cobrança no VMob Pay e mostra o Pix.
 * Os motoristas só são chamados depois que o Pay confirma (held); no dinheiro, logo após a abertura.
 */
export function AguardandoPagamento({ corrida, aoMudar }: { corrida: CorridaDoPassageiro; aoMudar: () => void }) {
  const p = usePaleta();
  const [estado, setEstado] = useState<EstadoDoPagamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [copiado, setCopiado] = useState(false);
  const [agora, setAgora] = useState(Date.now());
  const [cancelando, setCancelando] = useState(false);
  const [erroCancelar, setErroCancelar] = useState<string | null>(null);
  const aberto = useRef(false);

  const aplicar = useCallback(
    (novo: EstadoDoPagamento) => {
      // A consulta de estado do Pay às vezes volta sem o Pix (02/12/2026): mantém o QR que já veio,
      // senão a tela trocava o QR por "Gerando o código Pix..." no meio do pagamento.
      setEstado((anterior) => (novo.pix || !anterior?.pix ? novo : { ...novo, pix: anterior.pix }));
      // O servidor já mudou a corrida (held, open ou vencido): a tela de acompanhamento assume.
      if (novo.status_corrida && novo.status_corrida !== 'awaiting_payment') aoMudar();
      else if (novo.pay_status && FINAIS_SEM_PAGAMENTO.includes(novo.pay_status)) aoMudar();
    },
    [aoMudar],
  );

  // Abre a cobrança (repetir é seguro: o Pay devolve o mesmo QR).
  useEffect(() => {
    let vale = true;
    setErro(null);
    pedirAoPay<EstadoDoPagamento>({ acao: aberto.current ? 'estado' : 'abrir', corrida: corrida.id }).then((r) => {
      if (!vale) return;
      if (r.erro !== null) {
        setErro(r.erro);
        return;
      }
      aberto.current = true;
      aplicar(r.dado);
    });
    return () => {
      vale = false;
    };
  }, [corrida.id, tentativa, aplicar]);

  // Enquanto o Pix não é pago, consulta o Pay; o aviso do Pay também chega pelo servidor.
  const esperando = !!estado && !erro && (estado.pay_status === 'pending' || estado.pay_status === null);
  useEffect(() => {
    if (!esperando) return;
    const consultar = () => {
      void pedirAoPay<EstadoDoPagamento>({ acao: 'estado', corrida: corrida.id }).then((r) => {
        if (r.erro === null) aplicar(r.dado);
      });
    };
    const relogio = setInterval(consultar, CONSULTA_MS);
    // Quem paga vai ao app do banco e volta: confere o Pix na hora da volta.
    const volta = AppState.addEventListener('change', (situacao) => {
      if (situacao === 'active') consultar();
    });
    return () => {
      clearInterval(relogio);
      volta.remove();
    };
  }, [esperando, corrida.id, aplicar]);

  // Relógio do prazo do Pix.
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function copiar() {
    const codigo = estado?.pix?.copia_e_cola;
    if (!codigo) return;
    await Clipboard.setStringAsync(codigo);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 4000);
  }

  async function cancelar() {
    setCancelando(true);
    setErroCancelar(null);
    const { error } = await supabase.rpc('cancelar_corrida', { p_corrida: corrida.id, p_motivo: 'Desisti antes de pagar' });
    setCancelando(false);
    if (error) setErroCancelar(mensagemDeErro(error));
    else router.replace('/inicio');
  }

  const dinheiro = corrida.pagamento === 'cash';
  const codigo = estado?.pix?.copia_e_cola ?? null;
  const restante = estado?.pix?.vence_em ? segundosAte(estado.pix.vence_em, agora) : null;

  return (
    <Tela
      rodape={
        !dinheiro && codigo ? (
          <Botao rotulo={copiado ? 'Código copiado' : 'Copiar código Pix'} onPress={() => void copiar()} />
        ) : null
      }
    >
      <View style={{ gap: tokens.space.s1 }}>
        <Texto variante="titleL" accessibilityRole="header">
          {dinheiro ? 'Confirmando seu pedido' : 'Pague com Pix'}
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          {dinheiro
            ? 'Só um instante. Logo chamamos os motoristas perto de você.'
            : 'Assim que o Pix for pago, chamamos os motoristas perto de você. Esta tela atualiza sozinha.'}
        </Texto>
      </View>

      {erro ? (
        <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: () => setTentativa((n) => n + 1) }} />
      ) : null}

      {!dinheiro && estado ? (
        <View style={[styles.cartao, { backgroundColor: p.surface }]}>
          <View style={styles.linha}>
            <Texto variante="bodyM" cor="textMuted">
              Total a pagar
            </Texto>
            <Texto variante="display" tabular accessibilityLabel={`Total a pagar: ${formatarReais(estado.total_cents)}`}>
              {formatarReais(estado.total_cents)}
            </Texto>
          </View>
          {estado.pendencias_cents > 0 ? (
            <Texto variante="bodyS" cor="textMuted">
              Corrida {formatarReais(estado.preco_cents)} mais {formatarReais(estado.pendencias_cents)} em aberto de uma
              corrida anterior.
            </Texto>
          ) : null}

          {codigo ? (
            <QrPix codigo={codigo} />
          ) : (
            <Texto variante="bodyM" cor="textMuted" accessibilityLiveRegion="polite">
              Gerando o código Pix...
            </Texto>
          )}

          {restante !== null ? (
            <Texto variante="labelM" cor={restante < 60 ? 'warning' : 'textMuted'} tabular accessibilityLiveRegion="polite">
              {restante > 0 ? `O Pix vale por mais ${formatarRelogio(restante)}` : 'O prazo do Pix terminou.'}
            </Texto>
          ) : null}
          <Texto variante="bodyS" cor="textMuted">
            No app do seu banco, escolha pagar com Pix e leia o QR, ou use "Copiar código Pix" e cole na opção Pix copia e
            cola.
          </Texto>
        </View>
      ) : null}

      {!estado && !erro ? (
        <View style={[styles.cartao, styles.espera, { backgroundColor: p.surface }]}>
          <ActivityIndicator color={p.acaoTexto} accessibilityLabel="Aguarde" />
          <Texto variante="bodyM" cor="textMuted" accessibilityLiveRegion="polite">
            {dinheiro ? 'Registrando o pedido...' : 'Gerando seu código Pix. Leva alguns segundos.'}
          </Texto>
        </View>
      ) : null}

      {erroCancelar ? <Aviso tipo="erro" mensagem={erroCancelar} /> : null}
      <Texto
        variante="labelM"
        cor="action"
        accessibilityRole="button"
        accessibilityState={{ disabled: cancelando }}
        onPress={cancelando ? undefined : () => void cancelar()}
        style={{ paddingVertical: tokens.space.s3 }}
      >
        {cancelando ? 'Cancelando...' : 'Desistir do pedido (grátis, nada é cobrado)'}
      </Texto>
    </Tela>
  );
}

const styles = StyleSheet.create({
  cartao: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  espera: {
    alignItems: 'center',
    paddingVertical: tokens.space.s8,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: tokens.space.s3,
  },
});
