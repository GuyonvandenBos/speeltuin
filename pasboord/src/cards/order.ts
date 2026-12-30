import type { Card } from './types';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function searchCards(cards: Card[], query: string): Card[] {
  const q = plain(query.trim());
  return q ? cards.filter((c) => plain(`${c.name} ${c.note ?? ''}`).includes(q)) : cards;
}

/** Favourites keep their own order. The rest goes by how often a card is opened. */
export function splitCards(cards: Card[]) {
  return {
    favourites: cards.filter((c) => c.favourite),
    others: cards.filter((c) => !c.favourite).sort((a, b) => b.timesUsed - a.timesUsed),
  };
}
