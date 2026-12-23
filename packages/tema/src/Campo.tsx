import { type ComponentRef, type Ref, useState } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { estiloTexto, Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

export type CampoProps = TextInputProps & {
  rotulo: string;
  /** Mensagem de erro. Sempre em texto, nunca só pela cor. */
  erro?: string | null;
  ajuda?: string;
  /**
   * Nos dois apps o campo tem 56px e letra maior, no modelo do motorista (fundador, 22/12/2026).
   * `compacto` (44px) é só do painel operacional.
   */
  tamanho?: 'padrao' | 'motorista' | 'compacto';
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Campo({ rotulo, erro, ajuda, tamanho = 'padrao', style, onFocus, onBlur, ...props }: CampoProps) {
  const [focado, setFocado] = useState(false);
  const p = usePaleta();
  // Campo de senha ganha o olho para mostrar ou esconder o que foi digitado.
  const ehSenha = !!props.secureTextEntry;
  const [mostrar, setMostrar] = useState(false);

  return (
    <View style={styles.grupo}>
      <Texto variante="labelM" cor="textMuted">
        {rotulo}
      </Texto>
      <View style={styles.linha}>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={p.textMuted}
        selectionColor={p.acaoTexto}
        {...props}
        secureTextEntry={ehSenha ? !mostrar : props.secureTextEntry}
        onFocus={(e) => {
          setFocado(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocado(false);
          onBlur?.(e);
        }}
        style={[
          estiloTexto(tamanho === 'compacto' ? 'bodyM' : 'titleS', 'text', false, undefined, p),
          styles.campo,
          { backgroundColor: p.surfaceRaised, borderColor: p.border },
          { minHeight: tamanho === 'compacto' ? tokens.size.touchMin : tokens.size.touchDriver },
          focado && { borderColor: p.acaoTexto },
          erro ? { borderColor: p.danger } : null,
          ehSenha && { paddingRight: tokens.size.touchMin + tokens.space.s2 },
          style,
        ]}
      />
      {ehSenha ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mostrar ? 'Esconder a senha' : 'Mostrar a senha'}
          onPress={() => setMostrar((m) => !m)}
          style={styles.olho}
        >
          <Svg width={tokens.size.icon} height={tokens.size.icon} viewBox="0 0 24 24" fill="none">
            <Path
              d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"
              stroke={p.textMuted}
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
            <Circle cx={12} cy={12} r={3} stroke={p.textMuted} strokeWidth={1.75} />
            {mostrar ? null : <Path d="M3 3l18 18" stroke={p.textMuted} strokeWidth={1.75} strokeLinecap="round" />}
          </Svg>
        </Pressable>
      ) : null}
      </View>
      {erro ? (
        <Texto variante="bodyS" cor="danger" accessibilityLiveRegion="polite">
          Erro: {erro}
        </Texto>
      ) : ajuda ? (
        <Texto variante="bodyS" cor="textMuted">
          {ajuda}
        </Texto>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: {
    gap: tokens.space.s2,
  },
  linha: {
    justifyContent: 'center',
  },
  olho: {
    position: 'absolute',
    right: tokens.space.s1,
    width: tokens.size.touchMin,
    height: tokens.size.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  campo: {
    borderWidth: 1,
    borderRadius: tokens.radius.item,
    paddingHorizontal: tokens.space.s4,
  },
});
