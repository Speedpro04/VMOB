import { type ComponentRef, type Ref, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { estiloTexto, Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

export type CampoProps = TextInputProps & {
  rotulo: string;
  /** Mensagem de erro. Sempre em texto, nunca só pela cor. */
  erro?: string | null;
  ajuda?: string;
  tamanho?: 'padrao' | 'motorista';
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Campo({ rotulo, erro, ajuda, tamanho = 'padrao', style, onFocus, onBlur, ...props }: CampoProps) {
  const [focado, setFocado] = useState(false);
  const p = usePaleta();

  return (
    <View style={styles.grupo}>
      <Texto variante="labelM" cor="textMuted">
        {rotulo}
      </Texto>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={p.textMuted}
        selectionColor={p.acaoTexto}
        {...props}
        onFocus={(e) => {
          setFocado(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocado(false);
          onBlur?.(e);
        }}
        style={[
          estiloTexto(tamanho === 'motorista' ? 'titleS' : 'bodyM', 'text', false, undefined, p),
          styles.campo,
          { backgroundColor: p.surfaceRaised, borderColor: p.border },
          { minHeight: tamanho === 'motorista' ? tokens.size.touchDriver : tokens.size.touchMin },
          focado && { borderColor: p.borderStrong },
          erro ? { borderColor: p.danger } : null,
          style,
        ]}
      />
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
  campo: {
    borderWidth: 1,
    borderRadius: tokens.radius.item,
    paddingHorizontal: tokens.space.s4,
  },
});
