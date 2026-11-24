import { Texto, tokens, usePaleta } from '@vmob/tema';
import { StyleSheet, View } from 'react-native';

const IDADE_MAXIMA = 15;

/** Ano do modelo mais antigo aceito (15 anos de uso, fundador, 24/11/2026). O servidor confere de novo. */
export function anoMinimoDoVeiculo(): number {
  return new Date().getFullYear() - IDADE_MAXIMA;
}

export const IDADE_MAXIMA_DO_VEICULO = IDADE_MAXIMA;

type Grupo = 'todos' | 'veiculo';

function itens(grupo: Grupo): string[] {
  const veiculo = [
    `Carro com até ${IDADE_MAXIMA} anos de uso: ano do modelo ${anoMinimoDoVeiculo()} ou mais novo`,
    'Ar-condicionado funcionando',
    '4 portas',
    'CRLV em dia',
  ];
  if (grupo === 'veiculo') return veiculo;
  return [
    'CNH categoria B ou superior, dentro da validade, com a observação EAR (exerce atividade remunerada)',
    ...veiculo,
    'Certidão negativa de antecedentes criminais',
  ];
}

/**
 * Requisitos para dirigir pela VMob, à vista antes de o motorista começar (fundador, 24/11/2026).
 * Sem cumprir todos, o envio para análise é recusado pelo servidor.
 */
export function Requisitos({ grupo = 'todos' }: { grupo?: Grupo }) {
  const p = usePaleta();
  return (
    <View
      accessibilityRole="summary"
      style={[styles.bloco, { backgroundColor: p.surface, borderLeftColor: p.info }]}
    >
      <Texto variante="titleS">
        {grupo === 'todos' ? 'O que você precisa para dirigir pela VMob' : 'O carro precisa ter'}
      </Texto>
      {itens(grupo).map((item) => (
        <View key={item} style={styles.item}>
          <View style={[styles.marca, { backgroundColor: p.info }]} />
          <Texto variante="bodyM" style={styles.textoItem}>
            {item}
          </Texto>
        </View>
      ))}
      {grupo === 'todos' ? (
        <Texto variante="bodyS" cor="textMuted">
          Sem algum desses itens, o cadastro não é aprovado.
        </Texto>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    borderRadius: tokens.radius.bloco,
    borderLeftWidth: 4,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space.s3,
  },
  marca: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 9,
  },
  textoItem: {
    flex: 1,
  },
});
