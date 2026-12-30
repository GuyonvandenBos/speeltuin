import type { Barcode } from '@/barcode/types';
import type { CardColor } from '@/theme/colors';

export interface Card {
  id: string;
  name: string;
  note: string;
  color: CardColor;
  barcode: Barcode | null;
  /** File names inside the app's photo folder. Never a full path: iOS moves that folder on updates. */
  front: string | null;
  back: string | null;
  favourite: boolean;
  /** Order among the favourites. */
  position: number;
  timesUsed: number;
}

export type CardInput = Omit<Card, 'id' | 'position' | 'timesUsed'>;
