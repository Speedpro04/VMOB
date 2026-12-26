import { formatarReais } from '@vmob/supabase';
import { Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import { StyleSheet, View } from 'react-native';

/**
 * Regras de cancelamento, espera e estorno para o passageiro. Fonte: política decidida em
 * 13/11/2026 (docs/politica-cancelamento-estorno.md do VMOB-PAY, resumida no histórico do PRD)
 * e PRD cap. 7. Quem cobra e devolve é o VMob Pay.
 */
const SECOES: { titulo: string; itens: string[] }[] = [
  {
    titulo: 'Cancelar a corrida',
    itens: [
      'Antes de um motorista aceitar: grátis.',
      'Até 2 minutos depois do aceite, se o motorista ainda não chegou: grátis.',
      `Depois disso, ou com o motorista já no embarque: taxa de ${formatarReais(500)}.`,
      'Se o motorista cancelar, você recebe todo o valor de volta.',
    ],
  },
  {
    titulo: 'Motorista esperando no embarque',
    itens: [
      `Se você não aparecer em 10 minutos de espera, a corrida pode ser encerrada, com taxa de ${formatarReais(500)} mais o tempo de espera.`,
    ],
  },
  {
    titulo: 'Paradas no caminho',
    itens: [
      'Até 5 minutos de espera em cada parada: grátis.',
      `Do 6º ao 9º minuto: ${formatarReais(35)} por minuto, com aviso no app.`,
      'Com 10 minutos ou mais, o motorista pode encerrar a corrida na parada. Você paga o trajeto feito mais a espera, e o restante volta para você.',
    ],
  },
  {
    titulo: 'Pagamento e devolução',
    itens: [
      'O pagamento por Pix é feito antes da corrida.',
      'Quando há devolução no Pix, ela é automática e cai na hora.',
      'No Pix, a taxa nunca passa do valor da corrida.',
      'Em corrida paga em dinheiro, uma taxa devida entra na sua próxima corrida.',
    ],
  },
];

export default function Cancelamento() {
  const p = usePaleta();
  return (
    <Tela>
      <Texto variante="titleL" accessibilityRole="header">
        Cancelamento e estorno
      </Texto>
      {SECOES.map((s) => (
        <View key={s.titulo} style={styles.bloco}>
          <Texto variante="titleS">{s.titulo}</Texto>
          <View style={[styles.cartao, { backgroundColor: p.surface }]}>
            {s.itens.map((item, i) => (
              <View key={item} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
                <Texto variante="bodyM">{item}</Texto>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Tela>
  );
}

const styles = StyleSheet.create({
  bloco: {
    gap: tokens.space.s2,
  },
  cartao: {
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  item: {
    padding: tokens.space.s4,
  },
});
