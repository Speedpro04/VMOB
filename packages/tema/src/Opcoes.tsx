import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';

type OpcoesProps<T extends string | number> = {
  rotulo: string;
  opcoes: { valor: T; rotulo: string }[];
  valor: T | null | undefined;
  aoEscolher: (valor: T) => void;
  tamanho?: 'padrao' | 'motorista';
};

/** Escolha única em botões. O item escolhido ganha borda dupla e texto mais pesado, não só cor. */
export function Opcoes<T extends string | number>({ rotulo, opcoes, valor, aoEscolher, tamanho = 'padrao' }: OpcoesProps<T>) {
  return (
    <View style={styles.grupo} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
      <Texto variante="labelM" cor="textMuted">
        {rotulo}
      </Texto>
      <View style={styles.linha}>
        {opcoes.map((o) => {
          const ativo = o.valor === valor;
          return (
            <Pressable
              key={String(o.valor)}
              accessibilityRole="radio"
              accessibilityState={{ checked: ativo }}
              onPress={() => aoEscolher(o.valor)}
              style={[
                styles.opcao,
                { minHeight: tamanho === 'motorista' ? tokens.size.touchDriver : tokens.size.touchMin },
                ativo && styles.ativa,
              ]}
            >
              <Texto variante="labelM" peso={ativo ? 'semibold' : undefined}>
                {o.rotulo}
              </Texto>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: {
    gap: tokens.space.s2,
  },
  linha: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.s2,
  },
  opcao: {
    minWidth: tokens.size.touchDriver,
    paddingHorizontal: tokens.space.s4,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: tokens.radius.base,
    borderWidth: 1,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.surfaceRaised,
  },
  ativa: {
    borderWidth: 2,
    borderColor: tokens.color.borderStrong,
    backgroundColor: tokens.color.surface,
  },
});
