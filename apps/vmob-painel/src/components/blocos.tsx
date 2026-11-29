import { Texto, tokens, usePaleta } from '@vmob/tema';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

type Tom = 'neutro' | 'bom' | 'atencao' | 'perigo' | 'info';

function corDoTom(tom: Tom, p: ReturnType<typeof usePaleta>): string {
  if (tom === 'bom') return p.success;
  if (tom === 'atencao') return p.warning;
  if (tom === 'perigo') return p.danger;
  if (tom === 'info') return p.info;
  return p.border;
}

/** Bloco de seção com título e, se houver, um texto de apoio. */
export function Secao({ titulo, apoio, children, direita }: {
  titulo: string;
  apoio?: string;
  children: ReactNode;
  direita?: ReactNode;
}) {
  return (
    <View style={styles.secao}>
      <View style={styles.cabecaSecao}>
        <View style={{ flex: 1, gap: tokens.space.s1 }}>
          <Texto variante="titleS" accessibilityRole="header">{titulo}</Texto>
          {apoio ? <Texto variante="bodyS" cor="textMuted">{apoio}</Texto> : null}
        </View>
        {direita}
      </View>
      {children}
    </View>
  );
}

/** Grade de indicadores que quebra a linha sozinha. */
export function Grade({ children }: { children: ReactNode }) {
  return <View style={styles.grade}>{children}</View>;
}

/** Indicador: número grande, rótulo e um detalhe. A faixa à esquerda marca o tom, sempre com texto junto. */
export function Indicador({ rotulo, valor, detalhe, tom = 'neutro', largura = 200 }: {
  rotulo: string;
  valor: string | number;
  detalhe?: string;
  tom?: Tom;
  largura?: number;
}) {
  const p = usePaleta();
  return (
    <View style={[styles.cartao, { minWidth: largura, backgroundColor: p.surface, borderLeftColor: corDoTom(tom, p) }]}>
      <Texto variante="labelS" cor="textMuted">{rotulo}</Texto>
      <Texto variante="display" tabular>{valor}</Texto>
      {detalhe ? <Texto variante="bodyS" cor="textMuted">{detalhe}</Texto> : null}
    </View>
  );
}

/** Cartão comum, para listas e formulários. */
export function Cartao({ children, tom, style }: { children: ReactNode; tom?: Tom; style?: ViewStyle }) {
  const p = usePaleta();
  return (
    <View
      style={[
        styles.cartaoLivre,
        { backgroundColor: p.surface, borderColor: p.border },
        tom ? { borderLeftWidth: 4, borderLeftColor: corDoTom(tom, p) } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Etiqueta curta de estado. O texto diz o estado; a cor só reforça. */
export function Etiqueta({ texto, tom = 'neutro' }: { texto: string; tom?: Tom }) {
  const p = usePaleta();
  return (
    <View style={[styles.etiqueta, { borderColor: corDoTom(tom, p) }]}>
      <Texto variante="labelS" style={{ color: tom === 'neutro' ? p.textMuted : corDoTom(tom, p) }}>{texto}</Texto>
    </View>
  );
}

/** Linha de tabela: colunas com peso de largura. A primeira linha pode ser o cabeçalho. */
export function Linha({ colunas, cabecalho, aoTocar, selecionada }: {
  colunas: { conteudo: ReactNode; peso?: number; alinhar?: 'esquerda' | 'direita' }[];
  cabecalho?: boolean;
  aoTocar?: () => void;
  selecionada?: boolean;
}) {
  const p = usePaleta();
  const corpo = (
    <View
      style={[
        styles.linha,
        { borderBottomColor: p.border },
        cabecalho && { borderBottomColor: p.borderStrong },
        selecionada && { backgroundColor: p.surfaceRaised },
      ]}
    >
      {colunas.map((c, i) => (
        <View key={i} style={{ flex: c.peso ?? 1, alignItems: c.alinhar === 'direita' ? 'flex-end' : 'flex-start' }}>
          {typeof c.conteudo === 'string' || typeof c.conteudo === 'number' ? (
            <Texto variante={cabecalho ? 'labelS' : 'bodyS'} cor={cabecalho ? 'textMuted' : 'text'} tabular>
              {c.conteudo}
            </Texto>
          ) : (
            c.conteudo
          )}
        </View>
      ))}
    </View>
  );
  if (!aoTocar) return corpo;
  return (
    <Pressable accessibilityRole="button" onPress={aoTocar} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [hovered && { backgroundColor: p.surfaceRaised }]}>
      {corpo}
    </Pressable>
  );
}

/** Texto para quando a lista está vazia. */
export function Vazio({ texto }: { texto: string }) {
  return (
    <Texto variante="bodyS" cor="textMuted" style={{ paddingVertical: tokens.space.s3 }}>
      {texto}
    </Texto>
  );
}

const styles = StyleSheet.create({
  secao: {
    gap: tokens.space.s3,
  },
  cabecaSecao: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: tokens.space.s4,
  },
  grade: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.s3,
  },
  cartao: {
    flex: 1,
    borderRadius: tokens.radius.item,
    borderLeftWidth: 4,
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
  cartaoLivre: {
    borderRadius: tokens.radius.item,
    borderWidth: 1,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  etiqueta: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: tokens.radius.item,
    paddingHorizontal: tokens.space.s2,
    paddingVertical: 2,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.s3,
    paddingVertical: tokens.space.s2,
    paddingHorizontal: tokens.space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
