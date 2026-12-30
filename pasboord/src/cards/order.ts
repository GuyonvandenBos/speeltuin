import type { Card } from './types';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function searchCards(cards: Card[], query: string): Card[] {
  const q = plain(query.trim());
  return q ? cards.filter((c) => plain(`${c.name} ${c.note}`).includes(q)) : cards;
}

/** Favourites in the order the user gave them. The rest goes by how often a card is opened. */
export function splitCards(cards: Card[]) {
  return {
    favourites: cards.filter((c) => c.favourite).sort((a, b) => a.position - b.position),
    others: cards
      .filter((c) => !c.favourite)
      .sort((a, b) => b.timesUsed - a.timesUsed || a.name.localeCompare(b.name)),
  };
}
