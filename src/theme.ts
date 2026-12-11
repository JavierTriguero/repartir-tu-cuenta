import { Platform } from 'react-native';

export const C = {
  wine: '#6a1a33',
  wineDark: '#3a0d1b',
  blush: '#f3d3db',
  coral: '#ff6b4a',
  coralDark: '#c2381c',
  card: '#ffffff',
  ink: '#1f1416',
  mute: '#6f5d61',
  line: '#ecdfe2',
  soft: '#f7eef0',
  paper: '#fbfaf6',
};

export const F = {
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};
