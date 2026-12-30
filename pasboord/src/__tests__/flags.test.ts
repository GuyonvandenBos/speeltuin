import { searchCards, splitCards } from '@/cards/order';
import { sampleCards } from '@/cards/sample';
import { flagIds } from '@/flags/flags';
import { suggestFlag } from '@/flags/suggest';

test('there are 26 letters and 10 numerals', () => expect(flagIds).toHaveLength(36));

test('the first letter picks the flag', () => {
  expect(suggestFlag('Jumbo')).toBe('J');
  expect(suggestFlag('Één pas')).toBe('E');
  expect(suggestFlag('3-daagse')).toBe('N3');
  expect(suggestFlag('')).toBe('A');
});

test('a second card with the same letter gets another flag', () => {
  expect(suggestFlag('Jysk', ['J'])).toBe('Y');
  expect(suggestFlag('J', ['J'])).toBe('A');
  expect(suggestFlag('J', flagIds)).toBe('J');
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
