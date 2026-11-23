import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

/** Estrela de 5 pontas em 24x24, traço uniforme (padrão de ícones da marca). */
const ESTRELA =
  'M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z';

type EstrelasProps = {
  rotulo: string;
  valor: number | null;
  aoEscolher: (nota: number) => void;
};

/**
 * Nota de 1 a 5 em estrelas. Cada estrela é um alvo de 44px; a nota escolhida
 * aparece também por extenso, para não depender só da cor.
 */
export function Estrelas({ rotulo, valor, aoEscolher }: EstrelasProps) {
  const p = usePaleta();
  return (
    <View style={styles.grupo} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
      <Texto variante="labelM" cor="textMuted">
        {rotulo}
      </Texto>
      <View style={styles.linha}>
        {[1, 2, 3, 4, 5].map((n) => {
          const cheia = valor !== null && n <= valor;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={n === 1 ? '1 estrela' : `${n} estrelas`}
              accessibilityState={{ checked: valor === n }}
              onPress={() => aoEscolher(n)}
              style={styles.alvo}
            >
              <Svg width={36} height={36} viewBox="0 0 24 24">
                <Path
                  d={ESTRELA}
                  fill={cheia ? p.acaoTexto : 'none'}
                  stroke={cheia ? p.acaoTexto : p.borderStrong}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          );
        })}
      </View>
      <Texto variante="bodyS" cor="textMuted" accessibilityLiveRegion="polite">
        {valor === null ? 'Toque numa estrela.' : valor === 1 ? 'Você deu 1 estrela.' : `Você deu ${valor} estrelas.`}
      </Texto>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: {
    gap: tokens.space.s2,
  },
  linha: {
    flexDirection: 'row',
    gap: tokens.space.s1,
  },
  alvo: {
    width: tokens.size.touchMin,
    height: tokens.size.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
