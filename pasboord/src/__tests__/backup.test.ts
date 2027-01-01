import { strToU8, zipSync } from 'fflate';

import { BackupError, packBackup, unpackBackup } from '@/backup/backup';
import type { Card } from '@/cards/types';
import type { Checklist } from '@/lists/types';
import { sampleCards, sampleLists } from '@/testing/samples';

const photo = Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256);
const withPhotos: Card = { ...sampleCards[0], id: 'foto', name: 'Zoë’s pas "1"', barcode: null, front: 'a-1.jpg', back: 'b-2.jpg' };
const cards = [...sampleCards, withPhotos, { ...sampleCards[0], id: 'nul', barcode: { type: 'code128' as const, data: '0000123' } }];
const pack = (list: unknown[], lists: unknown[] = sampleLists) =>
  packBackup({ cards: list as Card[], lists: lists as Checklist[] }, () => photo);

const problem = (bytes: Uint8Array) => {
  try {
    unpackBackup(bytes);
  } catch (e) {
    return (e as BackupError).problem;
  }
};

test('everything comes back exactly, photos and leading zeros included', () => {
  const back = unpackBackup(pack(cards));
  expect(back.cards).toEqual(cards);
  expect(back.lists).toEqual(sampleLists);
  expect(Object.keys(back.photos)).toEqual(['a-1.jpg', 'b-2.jpg']);
  expect(Buffer.from(back.photos['a-1.jpg']).equals(Buffer.from(photo))).toBe(true);
});

test('an empty wallet can be backed up', () => expect(unpackBackup(pack([])).cards).toEqual([]));

test('other files are refused', () => {
  expect(problem(strToU8('hello'))).toBe('not-a-backup');
  expect(problem(zipSync({ 'cards.json': strToU8('{"cards":[]}') }))).toBe('not-a-backup');
  expect(problem(zipSync({ 'cards.json': strToU8('null') }))).toBe('not-a-backup');
});

test('a backup from a newer app is refused with its own message', () => {
  const json = JSON.stringify({ format: 'pasboord-backup', version: 3, cards: [] });
  expect(problem(zipSync({ 'cards.json': strToU8(json) }))).toBe('too-new');
});

test.each([
  ['a number instead of text', { barcode: { type: 'code128', data: 123 } }],
  ['an unknown barcode type', { barcode: { type: 'magic', data: '1' } }],
  ['a photo outside the folder', { front: '../../x.jpg' }],
  ['a missing name', { name: undefined }],
])('damaged: %s', (_what, change) => expect(problem(pack([{ ...sampleCards[0], ...change }]))).toBe('damaged'));

test.each([
  ['an unknown place', { items: [{ ...sampleLists[0].items[0], home: 'moon' }] }],
  ['an impossible time', { reminder: { kind: 'weekly', days: [1], hour: 25, minute: 0 } }],
  ['a weekly reminder without days', { reminder: { kind: 'weekly', days: [], hour: 8, minute: 0 } }],
  ['an empty item', { items: [{}] }],
])('damaged list: %s', (_what, change) =>
  expect(problem(pack(sampleCards, [{ ...sampleLists[0], ...change }]))).toBe('damaged'));

test('ticks are not part of a backup, and a missing card becomes words', () => {
  const list = { ...sampleLists[1], tickedAt: 5, items: [{ ...sampleLists[1].items[0], checked: true }] };
  const item = unpackBackup(pack([], [list])).lists![0].items[0];
  expect(item).toMatchObject({ cardId: null, checked: false });
});

test('a backup from phase 1 can still be restored', () => {
  const old = cards.map(({ physical: _p, home: _h, homeText: _t, ...rest }) => rest);
  const json = JSON.stringify({ format: 'pasboord-backup', version: 1, cards: old });
  const back = unpackBackup(zipSync({ 'cards.json': strToU8(json), 'photos/a-1.jpg': photo, 'photos/b-2.jpg': photo }));
  expect(back.lists).toBeNull();
  expect(back.cards).toEqual(cards.map((c) => ({ ...c, physical: c.barcode === null })));
});

test('a cut-off file is refused', () => expect(problem(pack(cards).slice(0, 900))).toBe('not-a-backup'));
