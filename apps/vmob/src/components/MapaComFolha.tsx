import { Cabecalho, limiteDeLargura, margemLateral, tokens, useModoTela, usePaleta } from '@vmob/tema';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Menor altura em que o mapa ainda mostra o trajeto. Com menos que isso, a folha fica com o lugar dele. */
const MENOR_MAPA = 80;

type MapaComFolhaProps = {
  mapa: ReactNode;
  /** Conteúdo da folha: rola quando não cabe. */
  children: ReactNode;
  /** Botões da folha: ficam sempre à vista, no fundo da tela. */
  acoes?: ReactNode;
};

/**
 * Mapa em cima e folha embaixo: início e acompanhamento da corrida.
 *
 * Com a barra do navegador aberta, a tela de um celular comum tem perto de 650px, e a folha não cabia:
 * os botões saíam da tela, sem rolagem (26/12/2026). Os botões agora são fixos, o resto da folha rola e
 * o mapa sai de cena quando sobraria só uma faixa dele. Teste as telas também em 360x640 e 390x664.
 */
export function MapaComFolha({ mapa, children, acoes }: MapaComFolhaProps) {
  const p = usePaleta();
  const modo = useModoTela();
  const margem = { paddingHorizontal: margemLateral[modo] };
  // As três alturas não dependem do mapa, então mostrar ou esconder o mapa não muda a conta.
  const [area, setArea] = useState(0);
  const [conteudo, setConteudo] = useState(0);
  const [botoes, setBotoes] = useState(0);
  const semMapa = area > 0 && conteudo > 0 && area - conteudo - botoes < MENOR_MAPA;
  // No tablet e no computador o mapa fica com a mesma margem da folha, alinhado à busca.
  // No celular ele vai de ponta a ponta, como nos apps de mobilidade.
  const mapaAlinhado = modo === 'celular' ? null : [styles.mapaAlinhado, { marginHorizontal: margemLateral[modo] }];

  return (
    <View style={[styles.tela, { backgroundColor: p.fundo }]}>
      <Cabecalho />
      <View style={[styles.coluna, limiteDeLargura]} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
        {/* O mapa continua montado quando sai de cena: criar de novo é lento em celular antigo. */}
        <View style={[styles.areaMapa, mapaAlinhado, semMapa && styles.escondido]}>{mapa}</View>
        <View style={[styles.folha, semMapa && styles.folhaInteira, { backgroundColor: p.fundo }]}>
          <ScrollView
            style={semMapa ? styles.rolagemInteira : styles.rolagem}
            contentContainerStyle={[styles.conteudo, margem, !acoes && styles.conteudoSemAcoes]}
            onContentSizeChange={(_largura, altura) => setConteudo(altura)}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          <SafeAreaView edges={['bottom']} onLayout={(e) => setBotoes(e.nativeEvent.layout.height)}>
            {acoes ? <View style={[styles.acoes, margem]}>{acoes}</View> : null}
          </SafeAreaView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
  },
  coluna: {
    flex: 1,
  },
  areaMapa: {
    flex: 1,
  },
  mapaAlinhado: {
    marginTop: tokens.space.s4,
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  escondido: {
    display: 'none',
  },
  folha: {
    flexShrink: 1,
    borderTopLeftRadius: tokens.radius.bloco,
    borderTopRightRadius: tokens.radius.bloco,
  },
  folhaInteira: {
    flex: 1,
  },
  rolagem: {
    flexGrow: 0,
    flexShrink: 1,
  },
  rolagemInteira: {
    flex: 1,
  },
  conteudo: {
    paddingTop: tokens.space.s4,
    gap: tokens.space.s4,
  },
  conteudoSemAcoes: {
    paddingBottom: tokens.space.s4,
  },
  acoes: {
    paddingTop: tokens.space.s4,
    paddingBottom: tokens.space.s4,
    gap: tokens.space.s3,
  },
});
