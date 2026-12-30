import type { Barcode } from '@/barcode/types';
import type { FlagId } from '@/flags/flags';

export interface Card {
  id: string;
  name: string;
  note?: string;
  flag: FlagId;
  barcode?: Barcode;
  favourite: boolean;
  timesUsed: number;
}
