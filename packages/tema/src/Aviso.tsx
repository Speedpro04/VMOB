import { StyleSheet, View } from 'react-native';

import { Botao } from './Botao';
import { Texto } from './Texto';
import { tokens } from './tokens';

type AvisoProps = {
  tipo: 'erro' | 'info';
  mensagem: string;
  /** Ação para sair do problema, como "Tentar de novo". Sempre secundária. */
  acao?: { rotulo: string; aoTocar: () => void };
};

/** Bloco de aviso. Nunca usa o laranja de ação; o tipo vai escrito, não só na cor. */
export function Aviso({ tipo, mensagem, acao }: AvisoProps) {
  const cor = tipo === 'erro' ? 'danger' : 'info';
  return (
    <View
      accessibilityRole="alert"
      style={[styles.aviso, { borderLeftColor: tokens.color[cor] }]}
    >
      <Texto variante="labelM" cor={cor}>
        {tipo === 'erro' ? 'Algo deu errado' : 'Aviso'}
      </Texto>
      <Texto variante="bodyM">{mensagem}</Texto>
      {acao ? <Botao variante="secundario" rotulo={acao.rotulo} onPress={acao.aoTocar} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  aviso: {
    backgroundColor: tokens.color.surface,
    borderRadius: tokens.radius.base,
    borderLeftWidth: 4,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
});
