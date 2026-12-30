import { searchCards, splitCards } from '@/cards/order';
import { sampleCards } from '@/cards/sample';
import { cardColors } from '@/theme/colors';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test.each(Object.entries(cardColors))('text on a %s card has good contrast', (_name, { fill, ink }) => {
  const [light, dark] = [luminance(fill), luminance(ink)].sort((a, b) => b - a);
  expect((light + 0.05) / (dark + 0.05)).toBeGreaterThan(4.5);
});

test('search ignores capitals and accents, and looks in notes', () => {
  expect(searchCards(sampleCards, 'JUMBÓ').map((c) => c.id)).toEqual(['jumbo']);
  expect(searchCards(sampleCards, 'steiger').map((c) => c.id)).toEqual(['zeil']);
});

test('favourites keep their order, the rest goes by use', () => {
  const { favourites, others } = splitCards(sampleCards);
  expect(favourites.map((c) => c.id)).toEqual(['jumbo', 'bieb', 'zeil']);
  expect(others.map((c) => c.timesUsed)).toEqual([23, 18, 6, 4, 3, 1]);
});
