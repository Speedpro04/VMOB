import 'mapbox-gl/dist/mapbox-gl.css';

import { tokens, usePaleta } from '@vmob/tema';
import mapboxgl from 'mapbox-gl';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { ESTILO_MAPA, tokenValido } from './config';
import { SemMapa } from './SemMapa';
import type { MapaProps } from './tipos';

/**
 * Mapa no navegador com o Mapbox GL JS. Serve para desenvolver e testar no computador;
 * o app de verdade usa a versão nativa (Mapa.tsx).
 */
export function Mapa({ token, centro, origem, destino, margemInferior = 0, style }: MapaProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapa = useRef<mapboxgl.Map | null>(null);
  const marcadorOrigem = useRef<mapboxgl.Marker | null>(null);
  const marcadorDestino = useRef<mapboxgl.Marker | null>(null);
  const valido = tokenValido(token);

  // Cria o mapa uma vez por token.
  useEffect(() => {
    if (!valido || !container.current) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({
      container: container.current,
      style: ESTILO_MAPA,
      center: centro,
      zoom: 14,
      attributionControl: true,
    });
    mapa.current = m;
    // O GL JS 2 só se ajusta quando a janela muda. A folha de baixo muda de altura,
    // então o mapa acompanha o tamanho do próprio contêiner.
    const observador = new ResizeObserver(() => m.resize());
    observador.observe(container.current);
    return () => {
      observador.disconnect();
      m.remove();
      mapa.current = null;
      marcadorOrigem.current = null;
      marcadorDestino.current = null;
    };
    // O centro inicial só vale na criação; depois a câmera segue origem e destino.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, valido]);

  // Marcadores e câmera.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;

    marcadorOrigem.current = posicionar(m, marcadorOrigem.current, origem, criarOrigem);
    marcadorDestino.current = posicionar(m, marcadorDestino.current, destino, criarDestino);

    const padding = { top: 48, left: 48, right: 48, bottom: margemInferior + 32 };
    if (origem && destino) {
      const caixa = new mapboxgl.LngLatBounds(origem, origem).extend(destino);
      m.fitBounds(caixa, { padding, duration: tokens.motion.slow, maxZoom: 16 });
    } else {
      m.easeTo({ center: origem ?? centro, zoom: 15, padding, duration: tokens.motion.slow });
    }
  }, [origem, destino, centro, margemInferior]);

  const fundo = usePaleta().fundo;
  if (!valido) return <SemMapa style={style} />;

  return (
    <View style={[{ flex: 1, backgroundColor: fundo }, style]}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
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

function criarDestino(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-label', 'Destino');
  Object.assign(el.style, {
    width: '22px',
    height: '22px',
    borderRadius: `${tokens.radius.item}px`,
    background: tokens.color.action,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });
  const miolo = document.createElement('div');
  Object.assign(miolo.style, { width: '8px', height: '8px', background: tokens.color.onBrand });
  el.appendChild(miolo);
  return el;
}
