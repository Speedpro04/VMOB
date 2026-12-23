import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Platform, Pressable, type PressableProps, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';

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

/** Quanto o botão cresce com o mouse em cima ou o dedo tocando (fundador, 22/12/2026). */
const ESCALA_EXPANDIDO = 1.06;

/** Escala do botão. Com as animações desligadas no aparelho, ele cresce de uma vez, sem transição. */
function useExpandir(expandido: boolean) {
  const escala = useRef(new Animated.Value(1)).current;
  const [semMovimento, setSemMovimento] = useState(false);

  useEffect(() => {
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => vivo && setSemMovimento(v));
    const escuta = AccessibilityInfo.addEventListener('reduceMotionChanged', setSemMovimento);
    return () => {
      vivo = false;
      escuta.remove();
    };
  }, []);

  useEffect(() => {
    Animated.timing(escala, {
      toValue: expandido ? ESCALA_EXPANDIDO : 1,
      duration: semMovimento ? 0 : tokens.motion.fast,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [escala, expandido, semMovimento]);

  return escala;
}

export type BotaoProps = Omit<PressableProps, 'children' | 'style'> & {
  rotulo: string;
  /**
   * Desde 23/11/2026 todos os botões têm a mesma cor; desde 22/12/2026, verde da logo com texto azul (fundador).
   * `secundario` fica só como marcação de intenção, para o caso de a hierarquia voltar.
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
  onHoverIn,
  onHoverOut,
  onPressIn,
  onPressOut,
  ...props
}: BotaoProps) {
  const inativo = disabled || carregando;
  // Todo botão é verde com texto azul da logo, em todas as telas (fundador, 22/12/2026).
  void variante;
  const [mouse, setMouse] = useState(false);
  const [dedo, setDedo] = useState(false);
  const escala = useExpandir((mouse || dedo) && !inativo);

  return (
    <Animated.View style={{ transform: [{ scale: escala }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: inativo, busy: carregando }}
        disabled={inativo}
        hitSlop={folgaDeToque(ALTURA[tamanho], ALVO[tamanho])}
        {...props}
        onHoverIn={(e) => {
          setMouse(true);
          onHoverIn?.(e);
        }}
        onHoverOut={(e) => {
          setMouse(false);
          onHoverOut?.(e);
        }}
        onPressIn={(e) => {
          setDedo(true);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          setDedo(false);
          onPressOut?.(e);
        }}
        style={({ pressed }) => [
          styles.base,
          // Pontas arredondadas (pílula), pedido do fundador em 23/11/2026.
          { minHeight: ALTURA[tamanho], borderRadius: tokens.radius.pilula },
          styles.acao,
          pressed && { backgroundColor: tokens.color.actionPressed },
          inativo && styles.inativo,
        ]}
      >
        <View style={styles.conteudo}>
          {carregando ? (
            <ActivityIndicator size="small" color={tokens.color.onBrand} accessibilityLabel="Carregando" />
          ) : (
            <Texto
              variante="labelM"
              cor="onBrand"
              // 600, o teto de peso da marca, para o rótulo pesar sobre o verde.
              peso="semibold"
            >
              {rotulo}
            </Texto>
          )}
        </View>
      </Pressable>
    </Animated.View>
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
  inativo: {
    opacity: 0.5,
  },
});
