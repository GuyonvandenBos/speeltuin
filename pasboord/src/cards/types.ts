import type { Barcode } from '@/barcode/types';
import type { CardColor } from '@/theme/colors';

import type { Place } from './place';

export interface Card extends Place {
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
  /** True: the real card has to come along. False: the phone is enough. */
  physical: boolean;
}

export type CardInput = Omit<Card, 'id' | 'position' | 'timesUsed'>;
