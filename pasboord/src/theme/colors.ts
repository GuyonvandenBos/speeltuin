import { useColorScheme } from 'react-native';

const navy = '#0B1D33';
const offWhite = '#F7F8F7';

/** The colours a card can have, with the text colour that reads well on each. Same in light and dark mode. */
export const cardColors = {
  navy: { fill: '#14304F', ink: offWhite },
  blue: { fill: '#005EB8', ink: offWhite },
  red: { fill: '#C8102E', ink: offWhite },
  yellow: { fill: '#FFD100', ink: navy },
  white: { fill: offWhite, ink: navy },
  green: { fill: '#1D5C4A', ink: offWhite },
  ice: { fill: '#A9CDE0', ink: navy },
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
  cardEdge: 'rgba(241,244,244,0.28)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Barcodes are always pure black on pure white. */
export const barcodeColors = { ink: '#000000', paper: '#FFFFFF' } as const;
