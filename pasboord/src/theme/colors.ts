import { useColorScheme } from 'react-native';

const navy = '#0B1D33';
const offWhite = '#F7F8F7';

/**
 * The colours a card can have. Each one fades from `fill` to `fade`: darker under light text and
 * lighter under dark text, so the name only gets easier to read.
 */
export const cardColors = {
  yellow: { fill: '#FFC900', fade: '#FFE680', ink: navy },
  sky: { fill: '#2BA9E0', fade: '#9ADAF3', ink: navy },
  blue: { fill: '#0A62B8', fade: '#063A73', ink: offWhite },
  navy: { fill: '#24486F', fade: '#0F2540', ink: offWhite },
  red: { fill: '#D0142F', fade: '#850B1D', ink: offWhite },
  green: { fill: '#23705A', fade: '#0F3F31', ink: offWhite },
  white: { fill: offWhite, fade: '#CBD6DC', ink: navy },
} as const;

export type CardColor = keyof typeof cardColors;

export interface Theme {
  dark: boolean;
  background: string;
  text: string;
  muted: string;
  line: string;
  field: string;
  action: string;
  onAction: string;
  danger: string;
  /** Thin edge around a card, so white shows on off-white and navy shows on navy. */
  cardEdge: string;
}

const light: Theme = {
  dark: false,
  background: '#EEF1F1',
  text: '#0B1D33',
  muted: '#4A5A6C',
  line: '#CCD4D8',
  field: '#FFFFFF',
  action: '#0B1D33',
  onAction: '#F7F8F7',
  danger: '#B00E27',
  cardEdge: 'rgba(11,29,51,0.22)',
};

const dark: Theme = {
  dark: true,
  background: '#0B1D33',
  text: '#F1F4F4',
  muted: '#A9B8C6',
  line: '#27405C',
  field: '#16304D',
  action: '#FFD100',
  onAction: '#0B1D33',
  danger: '#FF9AA5',
  cardEdge: 'rgba(241,244,244,0.28)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Barcodes are always pure black on pure white. */
export const barcodeColors = { ink: '#000000', paper: '#FFFFFF' } as const;
