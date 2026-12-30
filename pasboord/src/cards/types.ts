import type { Barcode } from '@/barcode/types';
import type { CardColor } from '@/theme/colors';

export interface Card {
  id: string;
  name: string;
  note?: string;
  color: CardColor;
  barcode?: Barcode;
  favourite: boolean;
  timesUsed: number;
}
