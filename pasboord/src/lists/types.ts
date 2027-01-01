import type { Place } from '@/cards/place';

/** Either a card from the app, or just a few words, such as "passport". */
export interface ListItem extends Place {
  id: string;
  /** Null for an item that is only words. The card itself then knows its name and place. */
  cardId: string | null;
  text: string;
  checked: boolean;
}

export type Reminder =
  /** Days from 1 (Monday) to 7 (Sunday). */
  | { kind: 'weekly'; days: number[]; hour: number; minute: number }
  /** A day as 2027-01-31, in the time of wherever the phone is. */
  | { kind: 'once'; date: string; hour: number; minute: number };

export interface Checklist {
  id: string;
  name: string;
  items: ListItem[];
  reminder: Reminder | null;
  /** When something was last ticked, in milliseconds. */
  tickedAt: number | null;
  /** A list that came with the app and was never changed. A backup may replace it. */
  untouched: boolean;
}

export type ChecklistInput = Pick<Checklist, 'name' | 'items' | 'reminder'>;
