import Mapbox, { Camera, LocationPuck, MapView, MarkerView } from '@rnmapbox/maps';
import { tokens } from '@vmob/tema';

import { ESTILO_MAPA, tokenValido, type Coordenada } from './config';
import { MarcadorDestino, MarcadorOrigem } from './Marcadores';
import { SemMapa } from './SemMapa';
import type { MapaProps } from './tipos';

let tokenAplicado: string | null = null;

/** Mapa nativo (Android e iOS) com o SDK da Mapbox. Exige build de desenvolvimento, não roda no Expo Go. */
export function Mapa({ token, centro, origem, destino, mostrarLocalizacao, margemInferior = 0, style }: MapaProps) {
  if (!tokenValido(token)) return <SemMapa style={style} />;
  if (tokenAplicado !== token) {
    void Mapbox.setAccessToken(token);
    tokenAplicado = token;
  }

  const caixa = origem && destino ? caixaDe(origem, destino) : undefined;

  return (
    <MapView
      style={[{ flex: 1 }, style]}
      styleURL={ESTILO_MAPA}
      scaleBarEnabled={false}
      compassEnabled={false}
      logoEnabled
      attributionEnabled
    >
      <Camera
        bounds={caixa}
        centerCoordinate={caixa ? undefined : (origem ?? centro)}
        zoomLevel={caixa ? undefined : 15}
        padding={{
          paddingTop: tokens.space.s12,
          paddingLeft: tokens.space.s12,
          paddingRight: tokens.space.s12,
          paddingBottom: margemInferior + tokens.space.s8,
        }}
        animationMode="easeTo"
        animationDuration={tokens.motion.slow}
      />
      {mostrarLocalizacao ? <LocationPuck puckBearingEnabled={false} /> : null}
      {origem ? (
        <MarkerView coordinate={origem} allowOverlap>
          <MarcadorOrigem />
        </MarkerView>
      ) : null}
      {destino ? (
        <MarkerView coordinate={destino} allowOverlap>
          <MarcadorDestino />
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
