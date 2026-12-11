import { Platform } from 'react-native';

export const LIGHT = {
  wine: '#6a1a33',
  blush: '#f3d3db',
  coral: '#ff6b4a',
  coralDark: '#c2381c',
  /** Fondo de botones principales: coral con contraste suficiente para texto blanco */
  cta: '#c63d1e',
  coralSoft: '#fff0ec',
  card: '#ffffff',
  ink: '#1f1416',
  mute: '#6f5d61',
  line: '#ecdfe2',
  soft: '#f7eef0',
  paper: '#fbfaf6',
  bg: '#f5f0f1',
  dash: '#d8cbce',
  ok: '#1f8a5b',
  okSoft: '#e7f6ee',
  warnBg: '#fff1e0',
  warnTxt: '#8a4a00',
  errBg: '#ffeae4',
  errTxt: '#8a1c00',
  /** Botón oscuro sobre fondo claro (y al revés en modo oscuro) */
  solid: '#1f1416',
  onSolid: '#ffffff',
  softTxt: '#6a1a33',
  barBg: 'rgba(255, 255, 255, 0.94)',
  shadow: '0px 2px 12px rgba(58, 13, 27, 0.07)',
};

export type Palette = typeof LIGHT;

export const DARK: Palette = {
  wine: '#521428',
  blush: '#f3d3db',
  coral: '#ff7a5c',
  coralDark: '#ff8f73',
  cta: '#c63d1e',
  coralSoft: '#3a211c',
  card: '#1e1719',
  ink: '#f4ecee',
  mute: '#a8979b',
  line: '#3a2f32',
  soft: '#2a2124',
  paper: '#241c1f',
  bg: '#120e0f',
  dash: '#4a3d41',
  ok: '#4cc38a',
  okSoft: '#15291f',
  warnBg: '#33240f',
  warnTxt: '#ffb35c',
  errBg: '#3a1a14',
  errTxt: '#ff9b85',
  solid: '#f4ecee',
  onSolid: '#1f1416',
  softTxt: '#f3d3db',
  barBg: 'rgba(30, 23, 25, 0.94)',
  shadow: '0px 2px 12px rgba(0, 0, 0, 0.4)',
};

/** Colores de avatar: uno por persona, en orden. */
export const AVATAR = ['#8a2446', '#ff6b4a', '#2f6fdb', '#1f8a5b', '#8a4fd6', '#d18b00', '#0e8a8a', '#c2387a'];

export const F = {
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};
