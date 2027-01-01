// Only for looking at the design in a browser. The real app uses storage.ts.
import type { Card } from '@/cards/types';
import type { Checklist } from '@/lists/types';

import { defaultSettings, type Settings } from './settings';
import type { Change } from './storage';

const read = <T,>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
const keep = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export const storage = {
  loadCards: () => read<Card[]>('cards', []),
  loadLists: () => read<Checklist[]>('lists', []),
  loadSettings: (): Settings => ({ ...defaultSettings, ...read('settings', {}) }),
  save({ cards = [], removeCards = [], lists }: Change) {
    const gone = new Set([...removeCards, ...cards.map((c) => c.id)]);
    keep('cards', [...storage.loadCards().filter((c) => !gone.has(c.id)), ...cards]);
    if (lists) keep('lists', lists);
  },
  saveSettings: (settings: Settings) => keep('settings', settings),
};
