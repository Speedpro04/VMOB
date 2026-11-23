import { StyleSheet, View } from 'react-native';

import { Aviso } from './Aviso';
import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

type CidadeItem = { id: number; name: string; active: boolean };

type ListaCidadesProps = {
  estado:
    | { tipo: 'carregando' }
    | { tipo: 'pronto'; cidades: CidadeItem[] }
    | { tipo: 'erro'; mensagem: string };
  aoTentarDeNovo: () => void;
};

/** As cidades da área da VMob, com o status de cada uma escrito por extenso. */
export function ListaCidades({ estado, aoTentarDeNovo }: ListaCidadesProps) {
  const p = usePaleta();
  const lista = [styles.lista, { backgroundColor: p.surface }];
  const linha = [styles.linha, { borderBottomColor: p.border }];
  if (estado.tipo === 'erro') {
    return <Aviso tipo="erro" mensagem={estado.mensagem} acao={{ rotulo: 'Tentar de novo', aoTocar: aoTentarDeNovo }} />;
  }

  if (estado.tipo === 'carregando') {
    return (
      <View style={lista} accessibilityLabel="Carregando cidades" accessibilityState={{ busy: true }}>
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={linha}>
            <View style={[styles.esqueleto, { backgroundColor: p.surfaceRaised }]} />
          </View>
        ))}
      </View>
    );
  }

  if (estado.cidades.length === 0) {
    return <Aviso tipo="info" mensagem="Nenhuma cidade cadastrada ainda." />;
  }

  // Cidades em operação primeiro.
  const ordenadas = [...estado.cidades].sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <View style={lista}>
      {ordenadas.map((cidade) => (
        <View key={cidade.id} style={linha}>
          <Texto variante="bodyM" cor={cidade.active ? 'text' : 'textMuted'}>
            {cidade.name}
          </Texto>
          <Texto variante="labelS" cor={cidade.active ? 'success' : 'textMuted'}>
            {cidade.active ? 'Em operação' : 'Próximas fases'}
          </Texto>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lista: {
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  linha: {
    minHeight: tokens.size.touchMin,
    paddingHorizontal: tokens.space.s4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  esqueleto: {
    width: 140,
    height: 12,
    borderRadius: tokens.radius.item,
  },
});
