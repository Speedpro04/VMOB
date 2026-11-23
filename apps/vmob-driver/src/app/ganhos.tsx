import { Aviso, Botao, Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useFicha } from '../lib/ficha';
import { formatarHora, formatarReais } from '../lib/formatos';
import { useGanhos } from '../lib/servidor';

/** Parte do motorista em cada corrida (PRD 3.1). O repasse oficial é calculado pelo VMob Pay. */
const PARTE_DO_MOTORISTA = 0.75;

/**
 * Ganhos do motorista pelo preço fechado das corridas concluídas.
 * Saldo, repasses e saques ficam no VMob Pay, que tem banco próprio.
 */
export default function TelaGanhos() {
  const { usuarioId, carregando: carregandoFicha } = useFicha();
  const { dado, carregando, erro, recarregar } = useGanhos();

  if (carregandoFicha) return null;
  if (!usuarioId) return <Redirect href="/" />;

  return (
    <Tela rodape={<Botao rotulo="Atualizar" tamanho="motorista" carregando={carregando} onPress={recarregar} />}>
      <Texto variante="titleL" accessibilityRole="header">
        Ganhos
      </Texto>

      {erro && dado ? (
        <Aviso tipo="info" mensagem={`Sem conexão agora. Mostrando o último dado recebido, das ${formatarHora(dado.agora)}.`} />
      ) : null}
      {erro && !dado ? <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: recarregar }} /> : null}

      {dado ? (
        <>
          <Periodo titulo="Hoje" corridas={dado.hoje.corridas} valorCents={dado.hoje.valor_cents} />
          <Periodo titulo="Últimos 7 dias" corridas={dado.semana.corridas} valorCents={dado.semana.valor_cents} />
        </>
      ) : !erro ? (
        <Texto variante="bodyS" cor="textMuted">
          Carregando ganhos...
        </Texto>
      ) : null}

      <Texto variante="bodyS" cor="textMuted">
        Valores pelo preço fechado de cada corrida, com 75% para você. O repasse oficial, o saldo e os saques vêm do VMob
        Pay.
      </Texto>
    </Tela>
  );
}

function Periodo({ titulo, corridas, valorCents }: { titulo: string; corridas: number; valorCents: number }) {
  const p = usePaleta();
  const suaParte = Math.round(valorCents * PARTE_DO_MOTORISTA);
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
