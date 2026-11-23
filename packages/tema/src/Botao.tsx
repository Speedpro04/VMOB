import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';

export type BotaoProps = Omit<PressableProps, 'children' | 'style'> & {
  rotulo: string;
  /**
   * `acao` é o botão laranja: um só por tela.
   * `secundario` serve para as demais ações.
   */
  variante?: 'acao' | 'secundario';
  /** `motorista` usa 56px de altura, para quem está ao volante. */
  tamanho?: 'padrao' | 'motorista';
  carregando?: boolean;
};

export function Botao({
  rotulo,
  variante = 'acao',
  tamanho = 'padrao',
  carregando = false,
  disabled,
  ...props
}: BotaoProps) {
  const inativo = disabled || carregando;
  const acao = variante === 'acao';
  const corTexto = acao ? 'onBrand' : 'text';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      {...props}
      style={({ pressed }) => [
        styles.base,
        { minHeight: tamanho === 'motorista' ? tokens.size.touchDriver : tokens.size.touchMin },
        acao ? styles.acao : styles.secundario,
        acao && pressed && { backgroundColor: tokens.color.actionPressed },
        !acao && pressed && { backgroundColor: tokens.color.surface },
        inativo && styles.inativo,
      ]}
    >
      <View style={styles.conteudo}>
        {carregando ? (
          <ActivityIndicator color={tokens.color[corTexto]} accessibilityLabel="Carregando" />
        ) : (
          <Texto
            variante={tamanho === 'motorista' ? 'titleS' : 'labelM'}
            cor={corTexto}
            // A ação principal usa 600, o teto de peso da marca, para o rótulo pesar sobre o laranja.
            peso={acao ? 'semibold' : undefined}
          >
            {rotulo}
          </Texto>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: tokens.radius.base,
    paddingHorizontal: tokens.space.s4,
    justifyContent: 'center',
  },
  conteudo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  acao: {
    backgroundColor: tokens.color.action,
  },
  secundario: {
    backgroundColor: tokens.color.surfaceRaised,
    borderWidth: 1,
    borderColor: tokens.color.border,
  },
  inativo: {
    opacity: 0.5,
  },
});
