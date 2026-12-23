import 'mapbox-gl/dist/mapbox-gl.css';

import { tokens } from '@vmob/tema';
import mapboxgl from 'mapbox-gl';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import type { MapaAoVivo as Dados } from '../lib/painel';

/** Centro de Taubaté, cidade do piloto. */
const CENTRO: [number, number] = [-45.5559, -23.0264];

/** Cores do mapa, todas dos tokens da zona clara. Cada camada também tem legenda em texto. */
export const CORES_DO_MAPA = {
  livre: tokens.color.claroSuccess,
  em_corrida: tokens.color.claroInfo,
  sem_sinal: tokens.color.claroWarning,
  // Azul da logo: em verde se confundiria com o motorista livre.
  pedido: tokens.color.bg,
  rota: tokens.color.bg,
} as const;

function geo(d: Dados) {
  return {
    motoristas: {
      type: 'FeatureCollection' as const,
      features: d.motoristas.map((m) => ({
        type: 'Feature' as const,
        properties: { nome: `${m.nome ?? 'Sem nome'}${m.teste ? ' (teste)' : ''}`, situacao: m.situacao, cidade: m.cidade },
        geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] },
      })),
    },
    pedidos: {
      type: 'FeatureCollection' as const,
      features: d.pedidos.map((p) => ({
        type: 'Feature' as const,
        properties: { espera: `${p.espera_min} min`, embarque: p.embarque ?? '' },
        geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
      })),
    },
    corridas: {
      type: 'FeatureCollection' as const,
      features: d.corridas.map((c) => ({
        type: 'Feature' as const,
        properties: { status: c.status, motorista: c.motorista ?? '' },
        geometry: { type: 'LineString' as const, coordinates: [c.de, c.para] },
      })),
    },
  };
}

/**
 * Mapa ao vivo do painel (só navegador): motoristas por situação, pedidos esperando com o tempo
 * de espera escrito e o trajeto em linha reta das corridas em curso. Clique num ponto para ver o nome.
 */
export function MapaAoVivo({ token, dados }: { token: string; dados: Dados | null }) {
  const caixa = useRef<HTMLDivElement | null>(null);
  const mapa = useRef<mapboxgl.Map | null>(null);
  const pronto = useRef(false);
  const enquadrou = useRef(false);
  const ultimo = useRef<Dados | null>(null);

  function aplicar(d: Dados) {
    const m = mapa.current;
    if (!m || !pronto.current) return;
    const g = geo(d);
    (m.getSource('motoristas') as mapboxgl.GeoJSONSource).setData(g.motoristas);
    (m.getSource('pedidos') as mapboxgl.GeoJSONSource).setData(g.pedidos);
    (m.getSource('corridas') as mapboxgl.GeoJSONSource).setData(g.corridas);
    // Enquadra uma vez, no primeiro dado com pontos; depois a câmera fica com a equipe.
    const pontos = [...d.motoristas.map((x) => [x.lng, x.lat]), ...d.pedidos.map((x) => [x.lng, x.lat])] as [number, number][];
    if (!enquadrou.current && pontos.length) {
      const b = new mapboxgl.LngLatBounds(pontos[0], pontos[0]);
      pontos.forEach((p) => b.extend(p));
      m.fitBounds(b, { padding: 80, maxZoom: 14, duration: 0 });
      enquadrou.current = true;
    }
  }

  useEffect(() => {
    if (!caixa.current) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({
      container: caixa.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: CENTRO,
      zoom: 12,
    });
    mapa.current = m;
    m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    const observador = new ResizeObserver(() => m.resize());
    observador.observe(caixa.current);

    m.on('load', () => {
      const vazio = { type: 'FeatureCollection' as const, features: [] };
      m.addSource('corridas', { type: 'geojson', data: vazio });
      m.addSource('motoristas', { type: 'geojson', data: vazio });
      m.addSource('pedidos', { type: 'geojson', data: vazio });

      m.addLayer({
        id: 'corridas',
        type: 'line',
        source: 'corridas',
        paint: {
          'line-color': CORES_DO_MAPA.rota,
          'line-width': 3,
          'line-opacity': 0.7,
          'line-dasharray': ['case', ['==', ['get', 'status'], 'accepted'], ['literal', [1, 2]], ['literal', [1, 0]]] as never,
        },
      });
      m.addLayer({
        id: 'pedidos-halo',
        type: 'circle',
        source: 'pedidos',
        paint: { 'circle-radius': 18, 'circle-color': CORES_DO_MAPA.pedido, 'circle-opacity': 0.18 },
      });
      m.addLayer({
        id: 'pedidos',
        type: 'circle',
        source: 'pedidos',
        paint: { 'circle-radius': 9, 'circle-color': CORES_DO_MAPA.pedido, 'circle-stroke-width': 2, 'circle-stroke-color': '#FFFFFF' },
      });
      m.addLayer({
        id: 'pedidos-espera',
        type: 'symbol',
        source: 'pedidos',
        layout: { 'text-field': ['get', 'espera'], 'text-size': 14, 'text-offset': [0, 1.6], 'text-font': ['Arial Unicode MS Bold', 'DIN Pro Bold'] },
        paint: { 'text-color': tokens.color.claroText, 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 },
      });
      m.addLayer({
        id: 'motoristas',
        type: 'circle',
        source: 'motoristas',
        paint: {
          'circle-radius': 7,
          'circle-color': [
            'match', ['get', 'situacao'],
            'online', CORES_DO_MAPA.livre,
            'em_corrida', CORES_DO_MAPA.em_corrida,
            CORES_DO_MAPA.sem_sinal,
          ] as never,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#FFFFFF',
        },
      });

      for (const camada of ['motoristas', 'pedidos']) {
        m.on('click', camada, (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const p = f.properties as Record<string, string>;
          const texto = camada === 'motoristas' ? `${p.nome} · ${p.cidade}` : `Esperando há ${p.espera}${p.embarque ? ` · ${p.embarque}` : ''}`;
          const el = document.createElement('div');
          el.style.font = '14px Arial';
          el.textContent = texto; // texto puro: nada de HTML vindo do banco
          new mapboxgl.Popup({ closeButton: false }).setLngLat(e.lngLat).setDOMContent(el).addTo(m);
        });
        m.on('mouseenter', camada, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', camada, () => (m.getCanvas().style.cursor = ''));
      }

      pronto.current = true;
      if (ultimo.current) aplicar(ultimo.current);
    });

    return () => {
      observador.disconnect();
      m.remove();
      mapa.current = null;
      pronto.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!dados) return;
    ultimo.current = dados;
    aplicar(dados);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados]);

  return (
    <View style={{ height: 560, borderRadius: tokens.radius.item, overflow: 'hidden', borderWidth: 1, borderColor: tokens.color.claroBorder }}>
      <div ref={caixa} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
