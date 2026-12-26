import { Aviso, Botao, Tela, TelaCarregando, Texto, tokens, usePaleta } from '@vmob/tema';
import { formatarHora, formatarHorario, formatarReais } from '@vmob/supabase';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFicha } from '../lib/ficha';
import { NOME_DO_LANCAMENTO, useSaldoDoPay } from '../lib/pagamento';
import { type Ganhos, useGanhos } from '../lib/servidor';

/** Parte do motorista em cada corrida (PRD 3.1). O repasse oficial é calculado pelo VMob Pay. */
const PARTE_DO_MOTORISTA = 0.75;

/**
 * Ganhos do motorista pelo preço fechado das corridas concluídas.
 * Saldo, repasses e saques ficam no VMob Pay, que tem banco próprio.
 */
export default function TelaGanhos() {
  const { usuarioId, carregando: carregandoFicha } = useFicha();
  const { dado, carregando, erro, recarregar } = useGanhos();
  const [vezDoPay, setVezDoPay] = useState(0);
  const pay = useSaldoDoPay(vezDoPay);

  if (carregandoFicha) return <TelaCarregando />;
  if (!usuarioId) return <Redirect href="/" />;

  function atualizar() {
    recarregar();
    setVezDoPay((n) => n + 1);
  }

  return (
    <Tela rodape={<Botao rotulo="Atualizar" tamanho="motorista" carregando={carregando || pay.carregando} onPress={atualizar} />}>
      <Texto variante="titleL" accessibilityRole="header">
        Ganhos
      </Texto>

      <SaldoOficial {...pay} />

      {erro && dado ? (
        <Aviso tipo="info" mensagem={`Sem conexão agora. Mostrando o último dado recebido, das ${formatarHora(dado.agora)}.`} />
      ) : null}
      {erro && !dado ? <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: recarregar }} /> : null}

      {dado ? (
        <>
          <Periodo titulo="Hoje" {...dado.hoje} />
          <Periodo titulo="Últimos 7 dias" {...dado.semana} />
        </>
      ) : !erro ? (
        <Texto variante="bodyS" cor="textMuted">
          Carregando ganhos...
        </Texto>
      ) : null}

      <Texto variante="bodyS" cor="textMuted">
        Hoje e últimos 7 dias: estimativa pelo preço fechado de cada corrida, com 75% para você. O valor que vale é o
        saldo do VMob Pay.
      </Texto>
    </Tela>
  );
}

/** Saldo oficial e extrato do VMob Pay. Sem resposta do Pay, a tela segue com a estimativa. */
function SaldoOficial({ saldo, extrato, erro }: ReturnType<typeof useSaldoDoPay>) {
  const p = usePaleta();
  if (!saldo && !extrato) {
    if (!erro) return null;
    return <Aviso tipo="info" mensagem={`Saldo do VMob Pay indisponível agora. ${erro}`} />;
  }
  const itens = (extrato?.itens ?? []).slice().reverse().slice(0, 20);
  return (
    <View style={[styles.bloco, { backgroundColor: p.surface }]}>
      <Texto variante="labelM" cor="textMuted">
        Saldo no VMob Pay
      </Texto>
      {saldo ? (
        <Texto
          variante="display"
          tabular
          cor={saldo.saldo_cents < 0 ? 'danger' : 'text'}
          accessibilityLabel={`Saldo no VMob Pay: ${saldo.saldo_cents < 0 ? 'negativo, ' : ''}${formatarReais(Math.abs(saldo.saldo_cents))}`}
        >
          {saldo.saldo_cents < 0 ? '- ' : ''}
          {formatarReais(Math.abs(saldo.saldo_cents))}
        </Texto>
      ) : null}
      {saldo?.dinheiro_pausado ? (
        <Aviso
          tipo="info"
          mensagem={`Seu saldo chegou ao limite de ${formatarReais(saldo.limite_negativo_cents)} negativos. Corridas em dinheiro ficam pausadas até o saldo voltar; corridas pagas com Pix continuam.`}
        />
      ) : saldo && saldo.saldo_cents < 0 ? (
        <Texto variante="bodyS" cor="textMuted">
          Saldo negativo vem da taxa da VMob nas corridas em dinheiro. Ele é descontado das corridas pagas com Pix.
        </Texto>
      ) : null}

      {extrato ? (
        <View style={{ gap: tokens.space.s1 }}>
          <Texto variante="labelM" cor="textMuted" style={{ marginTop: tokens.space.s2 }}>
            Últimos 7 dias
          </Texto>
          {itens.length === 0 ? (
            <Texto variante="bodyM">Nenhum lançamento.</Texto>
          ) : (
            itens.map((i, n) => (
              <View key={`${i.em}-${n}`} style={[styles.linha, { borderTopColor: p.border }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto variante="bodyM">{NOME_DO_LANCAMENTO[i.tipo] ?? 'Outros'}</Texto>
                  <Texto variante="bodyS" cor="textMuted">
                    {formatarHorario(i.em)}
                  </Texto>
                </View>
                <Texto variante="bodyM" tabular cor={i.valor_cents < 0 ? 'danger' : 'success'}>
                  {i.valor_cents < 0 ? '- ' : '+ '}
                  {formatarReais(Math.abs(i.valor_cents))}
                </Texto>
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

function Periodo({ titulo, corridas, valor_cents: valorCents, parte_cents }: { titulo: string } & Ganhos['hoje']) {
  const p = usePaleta();
  // O servidor soma corrida por corrida, com o arredondamento do Pay. A conta daqui é só para servidor anterior.
  const suaParte = parte_cents ?? Math.round(valorCents * PARTE_DO_MOTORISTA);
  return (
    <View style={[styles.bloco, { backgroundColor: p.surface }]}>
      <Texto variante="labelM" cor="textMuted">
        {titulo}
      </Texto>
      {corridas === 0 ? (
        <Texto variante="bodyM">Nenhuma corrida concluída.</Texto>
      ) : (
        <>
          <Texto variante="display" tabular>
            {formatarReais(suaParte)}
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            sua parte
          </Texto>
          <View style={[styles.linha, { borderTopColor: p.border }]}>
            <Texto variante="bodyM">Corridas concluídas</Texto>
            <Texto variante="bodyM" tabular>
              {corridas}
            </Texto>
          </View>
          <View style={[styles.linha, { borderTopColor: p.border }]}>
            <Texto variante="bodyM">Valor das corridas</Texto>
            <Texto variante="bodyM" tabular>
              {formatarReais(valorCents)}
            </Texto>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s2,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: tokens.space.s2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
