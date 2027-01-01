import { cardColors, type CardColor } from '@/theme/colors';

/** Shops whose card has a clear colour of its own. Close to it, not an exact brand colour. */
const known: [RegExp, CardColor][] = [
  [/\bjumbo\b/i, 'yellow'],
  [/\b(albert heijn|ah)\b/i, 'sky'],
  [/\bikea\b/i, 'blue'],
  [/\bhema\b/i, 'red'],
  [/\bkruidvat\b/i, 'red'],
  [/\bdecathlon\b/i, 'blue'],
  [/\banwb\b/i, 'yellow'],
];

/** A first suggestion when adding a card. The user can always pick another colour. */
export function suggestColor(name: string, inUse: CardColor[]): CardColor {
  const match = known.find(([shop]) => shop.test(name));
  if (match) return match[1];
  const count = (c: CardColor) => inUse.filter((u) => u === c).length;
  return (Object.keys(cardColors) as CardColor[]).reduce((a, b) => (count(b) < count(a) ? b : a));
}
