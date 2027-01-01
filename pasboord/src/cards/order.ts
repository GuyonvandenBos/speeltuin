import type { Card } from './types';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ignores capitals and accents. An empty search matches everything. */
export const matches = (text: string, query: string) => plain(text).includes(plain(query.trim()));

export const searchCards = (cards: Card[], query: string) => cards.filter((c) => matches(`${c.name} ${c.note}`, query));

/** Favourites in the order the user gave them. The rest goes by how often a card is opened. */
export function splitCards(cards: Card[]) {
  return {
    favourites: cards.filter((c) => c.favourite).sort((a, b) => a.position - b.position),
    others: cards
      .filter((c) => !c.favourite)
      .sort((a, b) => b.timesUsed - a.timesUsed || a.name.localeCompare(b.name)),
  };
}
