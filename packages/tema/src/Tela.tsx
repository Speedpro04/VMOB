import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { limiteDeLargura, margemLateral, useModoTela } from './layout';
import { tokens } from './tokens';

type TelaProps = {
  children: ReactNode;
  /** Área fixa no rodapé, onde fica a ação principal. */
  rodape?: ReactNode;
};

/**
 * Tela-base: fundo do app, margem lateral de 16, 24 ou 32px conforme o modo (celular, tablet ou
 * computador), largura máxima de 1140px e rodapé fixo para a ação principal.
 */
export function Tela({ children, rodape }: TelaProps) {
  const margem = { paddingHorizontal: margemLateral[useModoTela()] };
  return (
    <SafeAreaView style={styles.tela} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.conteudo, margem, limiteDeLargura]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {rodape ? <SafeAreaView edges={[]} style={[styles.rodape, margem, limiteDeLargura]}>{rodape}</SafeAreaView> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: tokens.color.bg,
  },
  conteudo: {
    flexGrow: 1,
    padding: tokens.space.s4,
    gap: tokens.space.s6,
  },
  rodape: {
    paddingHorizontal: tokens.space.s4,
    paddingBottom: tokens.space.s4,
    paddingTop: tokens.space.s2,
    gap: tokens.space.s3,
  },
});
