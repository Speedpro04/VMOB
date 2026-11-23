import { StyleSheet, View } from 'react-native';
import { tokens } from '@vmob/tema';

/** Embarque: ponto claro com borda marinho. Marcador de mapa pode ser redondo. */
export function MarcadorOrigem() {
  return <View accessibilityLabel="Embarque" style={styles.origem} />;
}

/** Destino: quadrado na cor de ação, o único elemento forte do mapa junto da rota. */
export function MarcadorDestino() {
  return (
    <View accessibilityLabel="Destino" style={styles.destinoFora}>
      <View style={styles.destinoDentro} />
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
    backgroundColor: tokens.color.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinoDentro: {
    width: 8,
    height: 8,
    backgroundColor: tokens.color.onBrand,
  },
});
