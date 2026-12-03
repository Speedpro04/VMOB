import type { StyleProp, ViewStyle } from 'react-native';

import type { Coordenada } from './config';

export type MapaProps = {
  /** Token público da Mapbox. Sem ele, o componente mostra o aviso de configuração. */
  token: string | undefined;
  /** Para onde a câmera aponta quando não há origem nem destino. */
  centro: Coordenada;
  origem?: Coordenada | null;
  destino?: Coordenada | null;
  /** `escuro` no app do motorista; `claro` (padrão) no passageiro. */
  estilo?: 'claro' | 'escuro';
  /** Desenho da rota entre o embarque e o destino. */
  rota?: Coordenada[] | null;
  /** Mostra o ponto azul da localização da pessoa. */
  mostrarLocalizacao?: boolean;
  /** Espaço que a folha inferior ocupa, para a câmera não esconder os marcadores atrás dela. */
  margemInferior?: number;
  /**
   * Arrastar, dar zoom e girar (padrão: sim). Desligado, o mapa é só uma imagem viva: serve para
   * mapas pequenos dentro de uma lista, onde o dedo precisa rolar a tela e não o mapa.
   */
  interativo?: boolean;
  style?: StyleProp<ViewStyle>;
};
