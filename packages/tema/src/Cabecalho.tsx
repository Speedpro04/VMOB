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
  celular: 132,
  tablet: 156,
  computador: 156,
};

/**
 * A logo oficial tem uns 16% de respiro vazio em cima e embaixo no próprio arquivo, e uns 8% à
 * esquerda. No cabeçalho esse respiro é recolhido com margem negativa, sem cortar nem redesenhar a logo.
 */
const RESPIRO_VERTICAL = 0.16;
const RESPIRO_ESQUERDO = 0.08;

type CabecalhoProps = {
  /** Troca as opções do menu só nesta tela. Sem isso, vale a lista do app (`MenuDoApp`). */
  menu?: ItemMenu[];
};

/**
 * Cabeçalho do app (fundador, 23/11/2026): logo à esquerda e menu hambúrguer branco à direita.
 * Ocupa a largura toda; logo e menu respeitam o limite de 1140px. A faixa fica no marinho da marca
 * no VMob (passageiro) e no grafite do ícone no VMob Driver (fundador, 03/12/2026), para os dois
 * apps se distinguirem; no Driver, uma linha fina separa a faixa do centro, do mesmo grafite.
 */
export function Cabecalho({ menu }: CabecalhoProps) {
  const modo = useModoTela();
  const largura = LOGO_POR_MODO[modo];
  const altura = largura / (1286 / 816);
  const doApp = useItensDoMenu();
  const itens = menu ?? doApp;
  const [aberto, setAberto] = useState(false);
  const [alturaFaixa, setAlturaFaixa] = useState(0);
  const margem = margemLateral[modo];
  const faixa = useZonaCentral() === 'escura' ? styles.faixaGrafite : styles.faixa;

  return (
    <SafeAreaView edges={['top']} style={faixa} onLayout={(e) => setAlturaFaixa(e.nativeEvent.layout.height)}>
      <View style={[styles.linha, limiteDeLargura, { paddingHorizontal: margem }]}>
        <Logo
          largura={largura}
          style={{
            marginVertical: -Math.round(altura * RESPIRO_VERTICAL),
            marginLeft: -Math.round(largura * RESPIRO_ESQUERDO),
          }}
        />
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
  faixaGrafite: {
    backgroundColor: tokens.color.canvas,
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
    gap: 5,
    marginRight: -tokens.space.s2,
    borderRadius: tokens.radius.item,
  },
  pressionado: {
    backgroundColor: paletas.escura.surface,
  },
  traco: {
    width: tokens.size.icon,
    height: 2,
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
