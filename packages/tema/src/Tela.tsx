import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Cabecalho } from './Cabecalho';
import type { ItemMenu } from './menu';
import { limiteDeLargura, margemLateral, useModoTela } from './layout';
import { tokens } from './tokens';
import { paletas, useZonaCentral, ZonaDeCor } from './zona';

/**
 * Largura do rodapé (fundador, 23/11/2026): o botão ocupa 75% da largura no celular e até 270px
 * no tablet e no computador (75% dos 360px anteriores), centralizado.
 */
const LARGURA_RODAPE = 270;

type TelaProps = {
  children: ReactNode;
  /** Área fixa no rodapé, onde fica a ação principal (botão laranja). */
  rodape?: ReactNode;
  /** Troca as opções do menu hambúrguer só nesta tela. */
  menu?: ItemMenu[];
};

/**
 * Tela-base no layout do fundador (23/11/2026):
 *   cabeçalho com a logo: marinho no VMob, grafite no VMob Driver;
 *   área central com rolagem, na zona do app: off-white no VMob (passageiro), grafite no VMob Driver;
 *   rodapé sem faixa própria, no fundo da área central, com a ação principal (botão em pílula).
 * Margem lateral de 16, 24 ou 32px conforme o modo e conteúdo limitado a 1140px; as faixas
 * azuis ocupam a largura toda.
 */
export function Tela({ children, rodape, menu }: TelaProps) {
  const modo = useModoTela();
  const margem = { paddingHorizontal: margemLateral[modo] };
  const centro = useZonaCentral();
  const larguraRodape = modo === 'celular' ? styles.rodapeCelular : styles.rodapeEstreito;
  return (
    <View style={[styles.tela, { backgroundColor: paletas[centro].fundo }]}>
      <Cabecalho menu={menu} />
      <KeyboardAvoidingView style={styles.meio} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.meio}
          contentContainerStyle={[styles.conteudo, margem, limiteDeLargura]}
          keyboardShouldPersistTaps="handled"
        >
          <ZonaDeCor zona={centro}>{children}</ZonaDeCor>
        </ScrollView>
        {rodape ? (
          <SafeAreaView edges={['bottom']}>
            <View style={[styles.rodape, margem, limiteDeLargura]}>
              <ZonaDeCor zona={centro}>
                <View style={[styles.rodapeConteudo, larguraRodape]}>{rodape}</View>
              </ZonaDeCor>
            </View>
          </SafeAreaView>
        ) : (
          <SafeAreaView edges={['bottom']} />
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
  },
  meio: {
    flex: 1,
  },
  conteudo: {
    flexGrow: 1,
    paddingTop: tokens.space.s6,
    paddingBottom: tokens.space.s6,
    gap: tokens.space.s6,
  },
  rodape: {
    paddingTop: tokens.space.s3,
    // O botão sobe 10px da borda de baixo (fundador, 23/11/2026).
    paddingBottom: tokens.space.s3 + 10,
  },
  rodapeConteudo: {
    gap: tokens.space.s3,
  },
  rodapeCelular: {
    width: '75%',
    alignSelf: 'center',
  },
  rodapeEstreito: {
    width: '100%',
    maxWidth: LARGURA_RODAPE,
    alignSelf: 'center',
  },
});
