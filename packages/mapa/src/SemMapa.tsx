import { Texto, tokens, usePaleta } from '@vmob/tema';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/** Fica no lugar do mapa quando falta o token da Mapbox. É aviso para a equipe, não para o passageiro. */
export function SemMapa({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.fundo, { backgroundColor: usePaleta().fundo }, style]} accessibilityRole="alert">
      <Texto variante="titleS">Mapa indisponível</Texto>
      <Texto variante="bodyS" cor="textMuted" style={styles.texto}>
        Falta o token público da Mapbox em EXPO_PUBLIC_MAPBOX_TOKEN, no .env.local do app.
      </Texto>
    </View>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space.s8,
    gap: tokens.space.s2,
  },
  texto: {
    textAlign: 'center',
  },
});
