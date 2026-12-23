import { StyleSheet, View } from 'react-native';
import { tokens } from '@vmob/tema';

/** Embarque: ponto claro com borda marinho. Marcador de mapa pode ser redondo. */
export function MarcadorOrigem() {
  return <View accessibilityLabel="Embarque" style={styles.origem} />;
}

/** Destino: quadrado na cor de ação, o único elemento forte do mapa junto da rota. */
export function MarcadorDestino({ estilo }: { estilo: 'claro' | 'escuro' }) {
  const escuro = estilo === 'escuro';
  return (
    <View accessibilityLabel="Destino" style={[styles.destinoFora, { backgroundColor: escuro ? tokens.color.actionText : tokens.color.claroActionText }]}>
      <View style={[styles.destinoDentro, { backgroundColor: escuro ? tokens.color.onBrand : tokens.color.brandWhite }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  origem: {
    width: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: tokens.color.text,
    borderWidth: 4,
    borderColor: tokens.color.bg,
  },
  destinoFora: {
    width: 22,
    height: 22,
    borderRadius: tokens.radius.item,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinoDentro: {
    width: 8,
    height: 8,
  },
});
