// Only for looking at the design in a browser. The real app uses storage.ts.
import type { Card } from '@/cards/types';

import { defaultSettings, type Settings } from './settings';

const read = <T,>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;

export const storage = {
  loadCards: () => read<Card[]>('cards', []),
  loadSettings: (): Settings => ({ ...defaultSettings, ...read('settings', {}) }),
  saveCards(cards: Card[], removeIds: string[] = []) {
    const gone = new Set([...removeIds, ...cards.map((c) => c.id)]);
    localStorage.setItem('cards', JSON.stringify([...storage.loadCards().filter((c) => !gone.has(c.id)), ...cards]));
  },
  saveSettings: (settings: Settings) => localStorage.setItem('settings', JSON.stringify(settings)),
};
