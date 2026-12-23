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

/**
 * Barras horizontais: rótulo, barra proporcional ao maior valor e o número escrito.
 * Uma cor só (o verde da marca); o número vai sempre em texto.
 */
export function Barras({ itens, cor }: { itens: { rotulo: string; valor: number; detalhe?: string }[]; cor?: string }) {
  const p = usePaleta();
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <View style={{ gap: tokens.space.s2 }}>
      {itens.map((i) => (
        <View key={i.rotulo} style={styles.barraLinha}>
          <Texto variante="bodyS" style={{ width: 220 }} numberOfLines={1}>{i.rotulo}</Texto>
          <View style={[styles.barraTrilho, { backgroundColor: p.surfaceRaised }]}>
            <View style={{ width: `${(i.valor / maior) * 100}%`, height: '100%', backgroundColor: cor ?? tokens.color.claroActionText, borderRadius: tokens.radius.item }} />
          </View>
          <Texto variante="labelS" tabular style={{ width: 90, textAlign: 'right' }}>{i.detalhe ?? i.valor}</Texto>
        </View>
      ))}
    </View>
  );
}

/**
 * Colunas verticais para séries no tempo (por hora, por dia). O valor aparece ao passar o mouse
 * e acima das colunas que não são zero; os rótulos de baixo vão um sim, um não quando são muitos.
 */
export function Colunas({ itens, altura = 140, cor }: { itens: { rotulo: string; valor: number }[]; altura?: number; cor?: string }) {
  const p = usePaleta();
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  const pular = itens.length > 16;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
      {itens.map((i, n) => (
        <View key={i.rotulo} style={{ flex: 1, alignItems: 'center', gap: 2 }} accessibilityLabel={`${i.rotulo}: ${i.valor}`}>
          <Texto variante="labelS" cor="textMuted" tabular style={{ minHeight: 20 }}>{i.valor > 0 ? i.valor : ''}</Texto>
          <View style={{ width: '100%', height: altura, justifyContent: 'flex-end', backgroundColor: p.surfaceRaised, borderRadius: tokens.radius.item }}>
            <View style={{ height: `${(i.valor / maior) * 100}%`, backgroundColor: cor ?? tokens.color.claroActionText, borderRadius: tokens.radius.item }} />
          </View>
          <Texto variante="labelS" cor="textMuted">{pular && n % 2 ? '' : i.rotulo}</Texto>
        </View>
      ))}
    </View>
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
  barraLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.s3,
  },
  barraTrilho: {
    flex: 1,
    height: 14,
    borderRadius: tokens.radius.item,
    overflow: 'hidden',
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
