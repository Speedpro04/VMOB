import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

type MarcarProps = {
  rotulo: string;
  ajuda?: string;
  marcado: boolean;
  aoMudar: (marcado: boolean) => void;
};

/** Caixa de confirmação com área de toque na linha inteira. */
export function Marcar({ rotulo, ajuda, marcado, aoMudar }: MarcarProps) {
  const p = usePaleta();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcado }}
      accessibilityLabel={rotulo}
      onPress={() => aoMudar(!marcado)}
      style={styles.linha}
    >
      <View style={[styles.caixa, { borderColor: p.borderStrong }, marcado && styles.caixaMarcada]}>
        {marcado ? <View style={styles.miolo} /> : null}
      </View>
      <View style={styles.textos}>
        <Texto variante="bodyM">{rotulo}</Texto>
        {ajuda ? (
          <Texto variante="bodyS" cor="textMuted">
            {ajuda}
          </Texto>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space.s3,
    minHeight: tokens.size.touchMin,
    paddingVertical: tokens.space.s2,
  },
  caixa: {
    width: tokens.size.icon,
    height: tokens.size.icon,
    borderRadius: tokens.radius.item,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caixaMarcada: {
    borderColor: tokens.color.action,
  },
  miolo: {
    width: 12,
    height: 12,
    borderRadius: tokens.radius.item,
    backgroundColor: tokens.color.action,
  },
  textos: {
    flex: 1,
    gap: tokens.space.s1,
  },
});
