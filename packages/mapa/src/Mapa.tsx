import Mapbox, { Camera, LineLayer, LocationPuck, MapView, MarkerView, ShapeSource } from '@rnmapbox/maps';
import { tokens } from '@vmob/tema';

import { ESTILO_MAPA, ESTILO_MAPA_ESCURO, tokenValido, type Coordenada } from './config';
import { MarcadorDestino, MarcadorOrigem } from './Marcadores';
import { SemMapa } from './SemMapa';
import type { MapaProps } from './tipos';

let tokenAplicado: string | null = null;

/** Mapa nativo (Android e iOS) com o SDK da Mapbox. Exige build de desenvolvimento, não roda no Expo Go. */
export function Mapa({ token, centro, origem, destino, rota, estilo = 'claro', mostrarLocalizacao, margemInferior = 0, interativo = true, style }: MapaProps) {
  if (!tokenValido(token)) return <SemMapa style={style} />;
  if (tokenAplicado !== token) {
    void Mapbox.setAccessToken(token);
    tokenAplicado = token;
  }

  const caixa = origem && destino ? caixaDe(origem, destino) : undefined;
  // Mapa pequeno (lista): respiro menor, para a rota ocupar o quadro.
  const borda = interativo ? tokens.space.s12 : tokens.space.s6;

  return (
    <MapView
      style={[{ flex: 1 }, style]}
      styleURL={estilo === 'escuro' ? ESTILO_MAPA_ESCURO : ESTILO_MAPA}
      scaleBarEnabled={false}
      compassEnabled={false}
      scrollEnabled={interativo}
      zoomEnabled={interativo}
      rotateEnabled={interativo}
      pitchEnabled={interativo}
      logoEnabled
      attributionEnabled
    >
      <Camera
        bounds={caixa}
        centerCoordinate={caixa ? undefined : (origem ?? centro)}
        zoomLevel={caixa ? undefined : 15}
        padding={{
          paddingTop: borda,
          paddingLeft: borda,
          paddingRight: borda,
          paddingBottom: margemInferior + (interativo ? tokens.space.s8 : tokens.space.s6),
        }}
        animationMode="easeTo"
        animationDuration={tokens.motion.slow}
      />
      {rota && rota.length > 1 ? (
        <ShapeSource id="rota" shape={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: rota } }}>
          <LineLayer
            id="rota-contorno"
            style={{ lineColor: estilo === 'escuro' ? tokens.color.bg : tokens.color.brandWhite, lineWidth: 8, lineCap: 'round', lineJoin: 'round' }}
          />
          <LineLayer
            id="rota"
            style={{ lineColor: estilo === 'escuro' ? tokens.color.actionText : tokens.color.claroActionText, lineWidth: 5, lineCap: 'round', lineJoin: 'round' }}
          />
        </ShapeSource>
      ) : null}
      {mostrarLocalizacao ? <LocationPuck puckBearingEnabled={false} /> : null}
      {origem ? (
        <MarkerView coordinate={origem} allowOverlap>
          <MarcadorOrigem />
        </MarkerView>
      ) : null}
      {destino ? (
        <MarkerView coordinate={destino} allowOverlap>
          <MarcadorDestino estilo={estilo} />
        </MarkerView>
      ) : null}
    </MapView>
  );
}

function caixaDe(a: Coordenada, b: Coordenada) {
  return {
    ne: [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
    sw: [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
  };
}
