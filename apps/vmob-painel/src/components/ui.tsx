import { Texto, tokens, usePaleta } from '@vmob/tema';
import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, View } from 'react-native';

/**
 * Visual próprio do painel interno (fundador, 29/11/2026), para não confundir com o VMob Pay:
 * barra lateral branca com detalhes em laranja, centro off-white com blocos brancos, cinza médio nas bordas, raio de
 * 3px em tudo (botão incluso) e Arial. Vale só no painel; os apps seguem com Inter e botão em pílula.
 * Cores só dos tokens da marca.
 */
export const VISUAL = {
  raio: tokens.radius.item, // 3px
  lateral: tokens.color.claroSurface, // barra lateral branca (fundador, 29/11/2026)
  lateralAtiva: tokens.color.claroSurfaceRaised, // seção atual e passagem do mouse
  destaque: tokens.color.action, // laranja da marca: traço da seção atual e detalhes
  marinho: tokens.color.bg,
  fundo: tokens.color.claroCanvas, // off-white
  bloco: tokens.color.claroSurface, // branco
  borda: tokens.color.claroBorder,
  cinzaMedio: tokens.color.claroBorderStrong,
} as const;

type BotaoProps = Omit<PressableProps, 'children' | 'style'> & { rotulo: string; carregando?: boolean };

/** Botão do painel: laranja, texto branco, raio de 3px. */
export function Botao({ rotulo, carregando = false, disabled, ...props }: BotaoProps) {
  const inativo = disabled || carregando;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      {...props}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.botao,
        (hovered || pressed) && { backgroundColor: pressed ? tokens.color.actionPressed : tokens.color.actionHover },
        inativo && styles.inativo,
      ]}
    >
      {carregando ? (
        <ActivityIndicator size="small" color={tokens.color.onBrand} accessibilityLabel="Carregando" />
      ) : (
        <Texto variante="labelM" cor="onBrand" peso="semibold">{rotulo}</Texto>
      )}
    </Pressable>
  );
}

/** Aviso do painel. O tipo vai escrito, não só na cor. */
export function Aviso({ tipo, mensagem }: { tipo: 'erro' | 'info'; mensagem: string }) {
  const p = usePaleta();
  const cor = tipo === 'erro' ? 'danger' : 'info';
  return (
    <View accessibilityRole="alert" style={[styles.aviso, { backgroundColor: p.surface, borderColor: VISUAL.borda, borderLeftColor: p[cor] }]}>
      <Texto variante="labelM" cor={cor}>{tipo === 'erro' ? 'Algo deu errado' : 'Aviso'}</Texto>
      <Texto variante="bodyM">{mensagem}</Texto>
    </View>
  );
}

const styles = StyleSheet.create({
  botao: {
    minHeight: 44,
    paddingHorizontal: tokens.space.s4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: VISUAL.raio,
    backgroundColor: tokens.color.action,
  },
  inativo: {
    opacity: 0.5,
  },
  aviso: {
    borderRadius: VISUAL.raio,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: tokens.space.s4,
    gap: tokens.space.s2,
  },
});
