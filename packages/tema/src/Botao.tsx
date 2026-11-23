import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

/**
 * Altura visível do botão (fundador, 23/11/2026): 25% menor que os 44px de antes (33px), mais
 * 4px e depois 3px em cima e embaixo para dar volume: 47px. É a mesma nos dois apps e nos dois
 * tamanhos, para os botões não ficarem desiguais. A área de toque é maior que o desenho: veja `ALVO`.
 */
const ALTURA_BOTAO = 33 + 2 * 4 + 2 * 3;
const ALTURA = { padrao: ALTURA_BOTAO, motorista: ALTURA_BOTAO } as const;

/** Área de toque: 44px no padrão e 56px no motorista (alvo para quem está ao volante), sem mudar o desenho. */
const ALVO = { padrao: tokens.size.touchMin, motorista: tokens.size.touchDriver } as const;

function folgaDeToque(altura: number, alvo: number) {
  const folga = Math.max(0, Math.ceil((alvo - altura) / 2));
  return { top: folga, bottom: folga };
}

export type BotaoProps = Omit<PressableProps, 'children' | 'style'> & {
  rotulo: string;
  /**
   * `acao` é o botão laranja: um só por tela.
   * `secundario` serve para as demais ações.
   */
  variante?: 'acao' | 'secundario';
  /** Os dois tamanhos têm a mesma altura visível (47px); `motorista` toca com 56px, `padrao` com 44px. */
  tamanho?: 'padrao' | 'motorista';
  carregando?: boolean;
};

export function Botao({
  rotulo,
  variante = 'acao',
  tamanho = 'padrao',
  carregando = false,
  disabled,
  ...props
}: BotaoProps) {
  const inativo = disabled || carregando;
  const acao = variante === 'acao';
  const corTexto = acao ? 'onBrand' : 'text';
  const p = usePaleta();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      hitSlop={folgaDeToque(ALTURA[tamanho], ALVO[tamanho])}
      {...props}
      style={({ pressed }) => [
        styles.base,
        // Pontas arredondadas (pílula), pedido do fundador em 23/11/2026.
        { minHeight: ALTURA[tamanho], borderRadius: tokens.radius.pilula },
        acao ? styles.acao : [styles.secundario, { backgroundColor: p.surfaceRaised, borderColor: p.border }],
        acao && pressed && { backgroundColor: tokens.color.actionPressed },
        !acao && pressed && { backgroundColor: p.surface },
        inativo && styles.inativo,
      ]}
    >
      <View style={styles.conteudo}>
        {carregando ? (
          <ActivityIndicator size="small" color={acao ? tokens.color.onBrand : p.text} accessibilityLabel="Carregando" />
        ) : (
          <Texto
            variante="labelM"
            cor={corTexto}
            // A ação principal usa 600, o teto de peso da marca, para o rótulo pesar sobre o laranja.
            peso={acao ? 'semibold' : undefined}
          >
            {rotulo}
          </Texto>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: tokens.space.s4,
    justifyContent: 'center',
  },
  conteudo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  acao: {
    backgroundColor: tokens.color.action,
  },
  secundario: {
    borderWidth: 1,
  },
  inativo: {
    opacity: 0.5,
  },
});
