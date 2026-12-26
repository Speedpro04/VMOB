import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

type OpcoesProps<T extends string | number> = {
  rotulo: string;
  opcoes: { valor: T; rotulo: string }[];
  valor: T | null | undefined;
  aoEscolher: (valor: T) => void;
  tamanho?: 'padrao' | 'motorista';
  /** Divide a linha por igual entre as opções, e o rótulo quebra se precisar. Para 2 ou 3 opções. */
  dividir?: boolean;
};

/** Escolha única em botões. O item escolhido ganha borda dupla e texto mais pesado, não só cor. */
export function Opcoes<T extends string | number>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
  tamanho = 'padrao',
  dividir = false,
}: OpcoesProps<T>) {
  const p = usePaleta();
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
                { borderColor: p.border, backgroundColor: p.surfaceRaised },
                { minHeight: tamanho === 'motorista' ? tokens.size.touchDriver : tokens.size.touchMin },
                dividir && styles.dividida,
                ativo && [styles.ativa, { borderColor: p.borderStrong, backgroundColor: p.surface }],
              ]}
            >
              <Texto variante="labelM" peso={ativo ? 'semibold' : 'medium'} style={styles.rotulo}>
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
    borderRadius: tokens.radius.item,
    borderWidth: 1,
  },
  ativa: {
    borderWidth: 2,
  },
  dividida: {
    flex: 1,
    paddingHorizontal: tokens.space.s2,
  },
  rotulo: {
    textAlign: 'center',
  },
});
