import { createContext, type ReactNode, useContext } from 'react';

import { tokens } from './tokens';

/**
 * Zonas de cor do app (layout do fundador, 23/11/2026):
 *   escura  cabeçalho (marinho no VMob, grafite no Driver) e o centro do VMob Driver em grafite;
 *   clara   o centro do VMob (passageiro) em off-white.
 * Os componentes leem a paleta da zona onde estão; o laranja do botão é o mesmo nas duas.
 */
export type Zona = 'escura' | 'clara';

export type Paleta = {
  /** Fundo da área central da zona. */
  fundo: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  danger: string;
  success: string;
  warning: string;
  info: string;
  /** Laranja de ação como texto, link ou contorno; o botão usa `tokens.color.action`. */
  acaoTexto: string;
};

const c = tokens.color;

export const paletas: Record<Zona, Paleta> = {
  escura: {
    fundo: c.canvas,
    surface: c.surface,
    surfaceRaised: c.surfaceRaised,
    border: c.border,
    borderStrong: c.borderStrong,
    text: c.text,
    textMuted: c.textMuted,
    danger: c.danger,
    success: c.success,
    warning: c.warning,
    info: c.info,
    acaoTexto: c.actionText,
  },
  clara: {
    fundo: c.claroCanvas,
    surface: c.claroSurface,
    surfaceRaised: c.claroSurfaceRaised,
    border: c.claroBorder,
    borderStrong: c.claroBorderStrong,
    text: c.claroText,
    textMuted: c.claroTextMuted,
    danger: c.claroDanger,
    success: c.claroSuccess,
    warning: c.claroWarning,
    info: c.claroInfo,
    acaoTexto: c.claroActionText,
  },
};

const ZonaAtual = createContext<Zona>('escura');
/** Zona do centro das telas, escolhida por app. */
const ZonaCentral = createContext<Zona>('escura');

/** Marca um trecho da tela como zona escura ou clara. */
export function ZonaDeCor({ zona, children }: { zona: Zona; children: ReactNode }) {
  return <ZonaAtual.Provider value={zona}>{children}</ZonaAtual.Provider>;
}

/**
 * Define a zona do centro das telas de um app. O VMob (passageiro) usa `clara`;
 * o VMob Driver, `escura`. Cabeçalho e rodapé são sempre escuros.
 */
export function TemaDoApp({ centro, children }: { centro: Zona; children: ReactNode }) {
  return (
    <ZonaCentral.Provider value={centro}>
      <ZonaAtual.Provider value={centro}>{children}</ZonaAtual.Provider>
    </ZonaCentral.Provider>
  );
}

export function useZona(): Zona {
  return useContext(ZonaAtual);
}

export function useZonaCentral(): Zona {
  return useContext(ZonaCentral);
}

/** Paleta da zona onde o componente está. */
export function usePaleta(): Paleta {
  return paletas[useContext(ZonaAtual)];
}
