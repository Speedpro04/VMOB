import { Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type Degrau = { nome: string; quando: string; oque: string };

const DEGRAUS: Degrau[] = [
  {
    nome: '1. Orientação',
    quando: 'Média das avaliações abaixo de 4,6 ou primeira reclamação séria.',
    oque: 'Você recebe um aviso no app e dicas para melhorar.',
  },
  {
    nome: '2. Advertência',
    quando: '3 reclamações sérias em 30 dias.',
    oque: 'A advertência fica registrada e a equipe conversa com você.',
  },
  {
    nome: '3. Suspensão',
    quando: 'Nova reclamação séria depois da advertência.',
    oque: 'Você fica de 3 a 7 dias sem poder ficar online.',
  },
  {
    nome: '4. Exclusão',
    quando: 'Nova reclamação séria depois da suspensão.',
    oque: 'O cadastro é encerrado e você deixa de dirigir pela VMob.',
  },
];

const GRAVES = [
  'Assédio de qualquer tipo',
  'Violência ou ameaça',
  'Dirigir depois de beber ou sob efeito de drogas',
  'Discriminação',
  'Outra pessoa dirigindo o carro no seu lugar',
  'Fraude, como corrida falsa ou cobrança por fora',
];

/**
 * Regras de conduta do motorista (fundador, 25/11/2026; PRD 8.3).
 * Só explica as regras: quem aplica advertência, suspensão e exclusão é a equipe.
 */
export default function Regras() {
  const p = usePaleta();

  return (
    <Tela>
      <Texto variante="titleL" accessibilityRole="header">
        Regras de conduta
      </Texto>
      <Texto variante="bodyM" cor="textMuted">
        A VMob quer que cada corrida seja segura e respeitosa para você e para o passageiro. Aqui estão as regras e o que
        acontece quando elas não são cumpridas.
      </Texto>

      <Pergunta titulo="Como a VMob acompanha a qualidade?">
        <Texto variante="bodyM">
          No fim de cada corrida, o passageiro dá de 1 a 5 estrelas. Notas de 1 a 3 pedem um motivo. A equipe acompanha a
          sua média e os motivos das notas.
        </Texto>
        <Texto variante="bodyM">
          Conta como reclamação séria a avaliação com o motivo condução perigosa ou motorista grosseiro, e a reclamação
          feita direto à equipe da VMob.
        </Texto>
      </Pergunta>

      <Pergunta titulo="O que acontece se houver reclamações?">
        <Texto variante="bodyM">As medidas sobem um degrau de cada vez:</Texto>
        <View style={[styles.lista, { backgroundColor: p.surface }]}>
          {DEGRAUS.map((d, i) => (
            <View
              key={d.nome}
              style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}
            >
              <Texto variante="titleS">{d.nome}</Texto>
              <Texto variante="bodyS" cor="textMuted">
                Quando: {d.quando}
              </Texto>
              <Texto variante="bodyM">{d.oque}</Texto>
            </View>
          ))}
        </View>
      </Pergunta>

      <Pergunta titulo="E nos casos graves?">
        <Texto variante="bodyM">
          Casos graves pulam os degraus. A conta fica suspensa na hora, enquanto a equipe apura, e o caso pode terminar em
          exclusão direto:
        </Texto>
        <View style={[styles.lista, styles.item, { backgroundColor: p.surface }]}>
          {GRAVES.map((g) => (
            <View key={g} style={styles.linha}>
              <View style={[styles.marca, { backgroundColor: p.warning }]} />
              <Texto variante="bodyM" style={styles.textoLinha}>
                {g}
              </Texto>
            </View>
          ))}
        </View>
      </Pergunta>

      <Pergunta titulo="Posso me defender?">
        <Texto variante="bodyM">
          Sim. Antes de uma suspensão ou exclusão, a VMob manda o motivo para o e-mail do seu cadastro, e você tem 7 dias
          para responder e explicar o que aconteceu. Nos casos graves, a suspensão vem primeiro e a sua defesa é ouvida
          durante a apuração.
        </Texto>
        <Texto variante="bodyM">
          Nenhuma suspensão ou exclusão é decidida só pelo sistema: uma pessoa da equipe sempre analisa o caso. Pela LGPD,
          você também pode pedir a revisão de qualquer decisão.
        </Texto>
      </Pergunta>

      <Pergunta titulo="A advertência fica para sempre?">
        <Texto variante="bodyM">
          Não. Depois de 90 dias sem nenhuma reclamação séria, você volta ao começo, sem degrau. A exclusão é definitiva.
        </Texto>
      </Pergunta>

      <Pergunta titulo="E se um passageiro me bloquear?">
        <Texto variante="bodyM">
          O passageiro pode pedir para não ser mais atendido por você. Isso não é uma punição: a VMob só não junta vocês
          dois de novo, e você não recebe aviso. Bloqueios muito acima da média da cidade fazem a equipe olhar o seu
          perfil com mais atenção.
        </Texto>
      </Pergunta>

      <Texto variante="bodyS" cor="textMuted">
        Tudo o que acontece em cada caso fica registrado, para proteger você e o passageiro.
      </Texto>
    </Tela>
  );
}

function Pergunta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={styles.bloco}>
      <Texto variante="titleM" accessibilityRole="header">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    gap: tokens.space.s3,
  },
  lista: {
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  item: {
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space.s3,
    paddingVertical: tokens.space.s1,
  },
  marca: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 9,
  },
  textoLinha: {
    flex: 1,
  },
});
