import { tokens, usePaleta } from '@vmob/tema';
import mapboxgl from 'mapbox-gl';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import { type Coordenada, ESTILO_MAPA, ESTILO_MAPA_ESCURO } from './config';
import type { MapaProps } from './tipos';

/** As mesmas opções do `Mapa`, já com o token conferido. */
export type MapaGLProps = MapaProps & { token: string };

/** Menor lado, em pixels, em que vale a pena mexer a câmera. Escondido ou quase sem altura, o mapa espera. */
const MENOR_LADO_PX = 40;

/** Quanto o mapa espera pelo estilo da Mapbox antes de abrir mesmo sem ele. */
const ESPERA_DO_ESTILO_MS = 6000;

/**
 * Estilo do Mapbox GL (controles, marcadores e créditos), entregue pela própria Mapbox na mesma versão do
 * pacote. Com `import` de CSS, o Expo põe o arquivo no <head> de todas as telas, e a primeira tela
 * esperava por ele mesmo sem mapa.
 */
export const estiloPronto = new Promise<void>((pronto) => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.crossOrigin = 'anonymous';
  link.href = `https://api.mapbox.com/mapbox-gl-js/v${mapboxgl.version}/mapbox-gl.css`;
  link.onload = () => pronto();
  link.onerror = () => pronto();
  document.head.appendChild(link);
  setTimeout(pronto, ESPERA_DO_ESTILO_MS);
});

/**
 * Mapa no navegador com o Mapbox GL JS, que sozinho pesa mais que o resto do app. Por isso este arquivo
 * só é baixado quando um mapa aparece: quem o usa é `Mapa.web.tsx`, que também confere o token.
 */
export function MapaGL({ token, rota, estilo = 'claro', margemInferior = 0, interativo = true, style, ...pontos }: MapaGLProps) {
  const centro = usePontoEstavel(pontos.centro);
  const origem = usePontoEstavel(pontos.origem);
  const destino = usePontoEstavel(pontos.destino);
  const container = useRef<HTMLDivElement | null>(null);
  const mapa = useRef<mapboxgl.Map | null>(null);
  const marcadorOrigem = useRef<mapboxgl.Marker | null>(null);
  const marcadorDestino = useRef<mapboxgl.Marker | null>(null);
  /** O último enquadramento, para refazer quando o mapa muda de tamanho. */
  const enquadrar = useRef<(() => void) | null>(null);

  // Cria o mapa uma vez por token.
  useEffect(() => {
    if (!container.current) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({
      container: container.current,
      style: estilo === 'escuro' ? ESTILO_MAPA_ESCURO : ESTILO_MAPA,
      center: centro,
      zoom: 14,
      attributionControl: true,
      interactive: interativo,
    });
    mapa.current = m;
    // O GL JS 2 só se ajusta quando a janela muda. A folha de baixo muda de altura,
    // então o mapa acompanha o tamanho do próprio contêiner.
    const observador = new ResizeObserver(() => {
      m.resize();
      enquadrar.current?.();
    });
    observador.observe(container.current);
    return () => {
      observador.disconnect();
      // Sair da tela com o mapa ainda carregando (ex.: o início pula para a corrida em andamento)
      // não pode derrubar o app: um erro aqui apagava tudo e deixava só o fundo azul.
      try {
        m.remove();
      } catch (e) {
        console.warn('Mapa: falha ao fechar o mapa', e);
      }
      mapa.current = null;
      enquadrar.current = null;
      marcadorOrigem.current = null;
      marcadorDestino.current = null;
    };
    // O centro inicial só vale na criação; depois a câmera segue origem e destino.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, estilo, interativo]);

  // Rota: linha verde (escura no mapa claro, viva no escuro) com contorno, para aparecer sobre as ruas.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const aplicar = () => {
      const dados = {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates: rota ?? [] },
      };
      const fonte = m.getSource('rota') as mapboxgl.GeoJSONSource | undefined;
      if (fonte) {
        fonte.setData(dados);
        return;
      }
      m.addSource('rota', { type: 'geojson', data: dados });
      m.addLayer({
        id: 'rota-contorno',
        type: 'line',
        source: 'rota',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': estilo === 'escuro' ? tokens.color.bg : tokens.color.brandWhite, 'line-width': 8 },
      });
      m.addLayer({
        id: 'rota',
        type: 'line',
        source: 'rota',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': estilo === 'escuro' ? tokens.color.actionText : tokens.color.claroActionText, 'line-width': 5 },
      });
    };
    // O evento 'load' só dispara uma vez; se a rota chega com os blocos do mapa ainda
    // carregando, espera o mapa ficar parado ('idle') e tenta de novo.
    let cancelado = false;
    const tentar = () => {
      if (cancelado) return;
      if (m.isStyleLoaded()) aplicar();
      else m.once('idle', tentar);
    };
    tentar();
    return () => {
      cancelado = true;
    };
  }, [rota]);

  // Marcadores e câmera.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;

    marcadorOrigem.current = posicionar(m, marcadorOrigem.current, origem, criarOrigem);
    marcadorDestino.current = posicionar(m, marcadorDestino.current, destino, () => criarDestino(estilo));

    enquadrar.current = () => enquadrarCamera(m, { centro, origem, destino, rota, margemInferior, interativo });
    enquadrar.current();
  }, [origem, destino, rota, centro, margemInferior, interativo]);

  const fundo = usePaleta().fundo;

  return (
    <View style={[{ flex: 1, backgroundColor: fundo }, style]}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
}

/**
 * O mesmo ponto enquanto as coordenadas não mudam. As telas leem o servidor a cada 5 segundos e recebem
 * um ponto novo com o mesmo valor; sem isto, a câmera voltava ao lugar no meio do gesto de quem arrasta.
 */
function usePontoEstavel<P extends Coordenada | null | undefined>(ponto: P): P {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ponto, [ponto?.[0], ponto?.[1]]);
}

type Enquadramento = Pick<MapaProps, 'centro' | 'origem' | 'destino' | 'rota'> & { margemInferior: number; interativo: boolean };

/**
 * Aponta a câmera para o embarque, o destino e a rota.
 *
 * As margens encolhem junto com o mapa. Com margem maior que o mapa (a folha de baixo cresce e sobra pouco),
 * o Mapbox calcula uma posição inválida e lança "Invalid LngLat object: (NaN, NaN)", o que derrubava a tela
 * inteira ao escolher o destino em celular comum (26/12/2026).
 */
function enquadrarCamera(m: mapboxgl.Map, { centro, origem, destino, rota, margemInferior, interativo }: Enquadramento) {
  // A folha pode ter mudado de altura neste mesmo instante: acerta o tamanho antes de calcular.
  m.resize();
  const { clientWidth: largura, clientHeight: altura } = m.getContainer();
  if (largura < MENOR_LADO_PX || altura < MENOR_LADO_PX) return;

  // Mapa pequeno (lista): respiro menor, para a rota ocupar o quadro.
  const borda = interativo ? 48 : 28;
  const embaixo = margemInferior + (interativo ? 32 : 28);
  // Pelo menos metade do mapa fica para o trajeto.
  const cabe = Math.min(1, altura / 2 / (borda + embaixo), largura / 2 / (borda * 2));
  const margem = { top: borda * cabe, left: borda * cabe, right: borda * cabe, bottom: embaixo * cabe };

  if (origem && destino) {
    const caixa = new mapboxgl.LngLatBounds(origem, origem).extend(destino);
    for (const ponto of rota ?? []) caixa.extend(ponto);
    m.fitBounds(caixa, { padding: margem, duration: tokens.motion.slow, maxZoom: 16 });
  } else {
    // `offset`, e não `padding`: o mapa guarda o `padding` do easeTo e o somaria ao do fitBounds.
    m.easeTo({
      center: origem ?? centro,
      zoom: 15,
      offset: [0, (margem.top - margem.bottom) / 2],
      duration: tokens.motion.slow,
    });
  }
}

function posicionar(
  m: mapboxgl.Map,
  atual: mapboxgl.Marker | null,
  ponto: [number, number] | null | undefined,
  criar: () => HTMLElement,
): mapboxgl.Marker | null {
  if (!ponto) {
    atual?.remove();
    return null;
  }
  if (atual) return atual.setLngLat(ponto);
  return new mapboxgl.Marker({ element: criar() }).setLngLat(ponto).addTo(m);
}

function criarOrigem(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-label', 'Embarque');
  Object.assign(el.style, {
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    background: tokens.color.text,
    border: `4px solid ${tokens.color.bg}`,
    boxSizing: 'border-box',
  });
  return el;
}

function criarDestino(estilo: 'claro' | 'escuro'): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-label', 'Destino');
  Object.assign(el.style, {
    width: '22px',
    height: '22px',
    borderRadius: `${tokens.radius.item}px`,
    background: estilo === 'escuro' ? tokens.color.actionText : tokens.color.claroActionText,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });
  const miolo = document.createElement('div');
  Object.assign(miolo.style, { width: '8px', height: '8px', background: estilo === 'escuro' ? tokens.color.onBrand : tokens.color.brandWhite });
  el.appendChild(miolo);
  return el;
}
