import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { limiteDeLargura, margemLateral, type ModoTela, useModoTela } from './layout';
import { Logo } from './Logo';
import { type ItemMenu, useItensDoMenu } from './menu';
import { Texto } from './Texto';
import { tokens } from './tokens';
import { paletas, useZonaCentral, ZonaDeCor } from './zona';

/** Largura da logo no cabeçalho em cada modo. */
const LOGO_POR_MODO: Record<ModoTela, number> = {
  celular: 116,
  tablet: 136,
  computador: 136,
};

/** Largura do ícone do menu hambúrguer. */
const LARGURA_MENU = 40;

type CabecalhoProps = {
  /** Troca as opções do menu só nesta tela. Sem isso, vale a lista do app (`MenuDoApp`). */
  menu?: ItemMenu[];
};

/**
 * Cabeçalho do app (fundador, 23/11/2026): logo à esquerda e menu hambúrguer branco à direita.
 * Ocupa a largura toda; logo e menu respeitam o limite de 1140px. A faixa fica no azul da
 * logo nos dois apps (fundador, 22/12/2026); no Driver, uma linha fina separa a faixa do centro em
 * grafite.
 */
export function Cabecalho({ menu }: CabecalhoProps) {
  const modo = useModoTela();
  const largura = LOGO_POR_MODO[modo];
  const doApp = useItensDoMenu();
  const itens = menu ?? doApp;
  const [aberto, setAberto] = useState(false);
  const [alturaFaixa, setAlturaFaixa] = useState(0);
  const margem = margemLateral[modo];
  const faixa = useZonaCentral() === 'escura' ? styles.faixaComLinha : styles.faixa;

  return (
    <SafeAreaView edges={['top']} style={faixa} onLayout={(e) => setAlturaFaixa(e.nativeEvent.layout.height)}>
      <View style={[styles.linha, limiteDeLargura, { paddingHorizontal: margem }]}>
        <Logo largura={largura} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={aberto ? 'Fechar menu' : 'Abrir menu'}
          accessibilityState={{ expanded: aberto }}
          onPress={() => setAberto((a) => !a)}
          style={({ pressed }) => [styles.hamburguer, pressed && styles.pressionado]}
        >
          <View style={styles.traco} />
          <View style={styles.traco} />
          <View style={styles.traco} />
        </Pressable>
      </View>

      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Fechar menu" onPress={() => setAberto(false)}>
          <View style={[styles.areaPainel, limiteDeLargura, { top: alturaFaixa, paddingHorizontal: margem }]}>
            <ZonaDeCor zona="escura">
              <View style={styles.painel} accessibilityRole="menu">
                {itens.length === 0 ? (
                  <View style={styles.item}>
                    <Texto variante="bodyM" cor="textMuted">
                      Nenhuma opção nesta tela.
                    </Texto>
                  </View>
                ) : (
                  itens.map((item, i) => (
                    <Pressable
                      key={item.rotulo}
                      accessibilityRole="menuitem"
                      onPress={() => {
                        setAberto(false);
                        item.aoTocar();
                      }}
                      style={({ pressed }) => [
                        styles.item,
                        i > 0 && styles.divisor,
                        pressed && { backgroundColor: paletas.escura.surfaceRaised },
                      ]}
                    >
                      <Texto variante="bodyM">{item.rotulo}</Texto>
                    </Pressable>
                  ))
                )}
              </View>
            </ZonaDeCor>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  faixa: {
    backgroundColor: tokens.color.bg,
  },
  faixaComLinha: {
    backgroundColor: tokens.color.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.border,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: tokens.space.s3,
  },
  hamburguer: {
    width: tokens.size.touchMin,
    height: tokens.size.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    // Os traços terminam na margem da tela, como o conteúdo.
    marginRight: -(tokens.size.touchMin - LARGURA_MENU) / 2,
    borderRadius: tokens.radius.item,
  },
  pressionado: {
    backgroundColor: paletas.escura.surface,
  },
  traco: {
    // 40px de largura (fundador, 22/12/2026); traço de 3px para acompanhar o tamanho.
    width: LARGURA_MENU,
    height: 3,
    borderRadius: tokens.radius.pilula,
    backgroundColor: tokens.color.brandWhite,
  },
  areaPainel: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'flex-end',
  },
  painel: {
    minWidth: 220,
    marginTop: tokens.space.s1,
    backgroundColor: paletas.escura.surface,
    borderRadius: tokens.radius.bloco,
    borderWidth: 1,
    borderColor: paletas.escura.border,
    overflow: 'hidden',
  },
  item: {
    minHeight: tokens.size.touchMin + tokens.space.s1,
    justifyContent: 'center',
    paddingHorizontal: tokens.space.s4,
  },
  divisor: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: paletas.escura.border,
  },
});
