import { useColorScheme } from 'react-native';

/** The colours of the flags themselves. They never change with light or dark mode. */
export const flagColors = {
  white: '#F7F8F7',
  blue: '#005EB8',
  red: '#C8102E',
  yellow: '#FFD100',
  black: '#1C1B1A',
} as const;

export type FlagColor = keyof typeof flagColors;

export interface Theme {
  dark: boolean;
  background: string;
  text: string;
  muted: string;
  line: string;
  halyard: string;
  field: string;
  action: string;
  onAction: string;
  /** Thin edge around a flag, so white shows on off-white and black shows on navy. */
  flagEdge: string;
}

const light: Theme = {
  dark: false,
  background: '#EEF1F1',
  text: '#0B1D33',
  muted: '#4A5A6C',
  line: '#CCD4D8',
  halyard: '#0B1D33',
  field: '#FFFFFF',
  action: '#0B1D33',
  onAction: '#F7F8F7',
  flagEdge: 'rgba(11,29,51,0.22)',
};

const dark: Theme = {
  dark: true,
  background: '#0B1D33',
  text: '#F1F4F4',
  muted: '#A9B8C6',
  line: '#27405C',
  halyard: '#C4D0DA',
  field: '#16304D',
  action: '#FFD100',
  onAction: '#0B1D33',
  flagEdge: 'rgba(241,244,244,0.28)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Barcodes are always pure black on pure white. */
export const barcodeColors = { ink: '#000000', paper: '#FFFFFF' } as const;
