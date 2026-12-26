import { recarregarSeMudou, Texto, tokens, usePaleta } from '@vmob/tema';
import { Component, type ComponentType, type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { tokenValido } from './config';
import type { MapaGLProps } from './MapaGL';
import { SemMapa } from './SemMapa';
import type { MapaProps } from './tipos';

/** O mapa já baixado nesta aba. As telas seguintes abrem com ele direto, sem piscar. */
let baixado: ComponentType<MapaGLProps> | null = null;
let pedido: Promise<void> | null = null;

/** Baixa o mapa uma vez só, mesmo com vários na tela. Se falhar, o próximo pedido tenta de novo. */
function baixarMapa(): Promise<void> {
  pedido ??= baixar().catch((erro) => {
    pedido = null;
    throw erro;
  });
  return pedido;
}

async function baixar(): Promise<void> {
  adiantarConexao();
  try {
    const { MapaGL, estiloPronto } = await import('./MapaGL');
    await estiloPronto;
    baixado = MapaGL;
  } catch (erro) {
    // Aba aberta antes de um deploy: o arquivo do mapa mudou de nome no servidor. Com versão nova no ar,
    // a página recarrega sozinha, e não há mais o que mostrar aqui.
    if (await recarregarSeMudou()) await new Promise(() => {});
    throw erro;
  }
}

/** Abre a conexão com a Mapbox enquanto o código do mapa ainda está chegando. */
function adiantarConexao() {
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.crossOrigin = 'anonymous';
  link.href = 'https://api.mapbox.com';
  document.head.appendChild(link);
}

/**
 * Se o mapa falhar ao desenhar (aparelho sem WebGL, erro do Mapbox), só o lugar dele muda. Sem isto o erro
 * subia e trocava a tela inteira por "Algo deu errado", e a pessoa não conseguia pedir a corrida.
 */
class ProtecaoDoMapa extends Component<{ aoFalhar: () => void; children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  componentDidCatch(erro: Error) {
    console.error('Mapa: erro ao desenhar', erro);
    this.props.aoFalhar();
  }

  render() {
    return this.state.falhou ? null : this.props.children;
  }
}

/**
 * Mapa no navegador. O código do Mapbox pesa mais que o resto do app, então ele só é baixado quando a
 * primeira tela com mapa abre; as outras telas aparecem sem esperar por ele (26/12/2026).
 * Se o mapa não vier ou falhar, o aviso fica só no lugar dele e a tela continua funcionando.
 * O app das lojas usa a versão nativa (Mapa.tsx).
 */
export function Mapa(props: MapaProps) {
  const { token, style } = props;
  const valido = tokenValido(token);
  const [MapaPronto, setMapaPronto] = useState(() => baixado);
  const [falhou, setFalhou] = useState(false);

  const carregar = useCallback(() => {
    setFalhou(false);
    baixarMapa().then(
      () => setMapaPronto(() => baixado),
      () => setFalhou(true),
    );
  }, []);

  const esperando = valido && !MapaPronto;
  useEffect(() => {
    if (esperando) carregar();
  }, [esperando, carregar]);

  const fundo = usePaleta().fundo;
  if (!valido) return <SemMapa style={style} />;
  if (MapaPronto && !falhou) {
    return (
      <ProtecaoDoMapa aoFalhar={() => setFalhou(true)}>
        <MapaPronto {...props} token={token} />
      </ProtecaoDoMapa>
    );
  }
  return (
    <Pressable
      accessibilityRole={falhou ? 'button' : undefined}
      disabled={!falhou}
      onPress={carregar}
      style={[styles.espera, { backgroundColor: fundo }, style]}
    >
      <Texto
        variante="bodyS"
        cor={falhou ? 'action' : 'textMuted'}
        style={styles.texto}
        accessibilityLiveRegion="polite"
      >
        {falhou ? 'O mapa não carregou. Toque aqui para tentar de novo.' : 'Carregando o mapa...'}
      </Texto>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  espera: {
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space.s4,
  },
  texto: {
    textAlign: 'center',
  },
});
