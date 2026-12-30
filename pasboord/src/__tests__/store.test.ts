import type { Card } from '@/cards/types';
import { sampleCards } from '@/testing/samples';

// The real SQL runs here, on the SQLite that comes with Node.
const mockFile: { db?: unknown } = {};
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => {
    const { DatabaseSync } = jest.requireActual('node:sqlite');
    const db = (mockFile.db ??= new DatabaseSync(':memory:')) as import('node:sqlite').DatabaseSync;
    return {
      execSync: (sql: string) => db.exec(sql),
      runSync: (sql: string, params: never[]) => db.prepare(sql).run(...params),
      getAllSync: (sql: string) => db.prepare(sql).all().map((r) => ({ ...r })),
      getFirstSync: (sql: string) => db.prepare(sql).get() ?? null,
      withTransactionSync(task: () => void) {
        db.exec('BEGIN');
        try { task(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
      },
    };
  },
}));
const mockPhotos = new Map<string, Uint8Array>();
jest.mock('@/photos/photos', () => ({
  photos: {
    write: (n: string, b: Uint8Array) => void mockPhotos.set(n, b),
    remove: (n: string) => void mockPhotos.delete(n),
  },
}));

type Store = typeof import('@/store/store');
/** Loads the app's memory from scratch, as after closing and reopening the app. */
const restart = (): Store => {
  jest.resetModules();
  return require('@/store/store');
};
const input = { name: 'Jumbo', note: '', color: 'yellow' as const, barcode: { type: 'ean13' as const, data: '2612345678905' }, front: null, back: null, favourite: false };

beforeEach(() => {
  mockFile.db = undefined;
  mockPhotos.clear();
});

test('cards and settings survive a restart, leading zeros included', () => {
  let store = restart();
  const card = store.addCard({ ...input, barcode: { type: 'code128', data: '000123' } });
  store.countUse(card.id);
  store.changeSettings({ language: 'nl' });
  store = restart();
  expect(store.getState().cards).toEqual([{ ...card, timesUsed: 1 }]);
  expect(store.getState().settings).toEqual({ language: 'nl', applePayTip: true, haptics: true });
});

test('deleting a card also deletes its photos, replacing a photo only the old one', () => {
  const store = restart();
  ['a.jpg', 'b.jpg', 'c.jpg'].forEach((n) => mockPhotos.set(n, new Uint8Array()));
  const card = store.addCard({ ...input, barcode: null, front: 'a.jpg', back: 'b.jpg' });
  store.updateCard(card.id, { front: 'c.jpg' });
  expect([...mockPhotos.keys()]).toEqual(['b.jpg', 'c.jpg']);
  store.deleteCard(card.id);
  expect(mockPhotos.size).toBe(0);
  expect(restart().getState().cards).toEqual([]);
});

test('favourites can be put in order, and a new one goes last', () => {
  let store = restart();
  const ids = ['a', 'b', 'c'].map((name) => store.addCard({ ...input, name, favourite: name !== 'c' }).id);
  store.orderFavourites([ids[1], ids[0]]);
  store.updateCard(ids[2], { favourite: true });
  store = restart();
  const names = store.getState().cards.filter((c) => c.favourite).sort((x, y) => x.position - y.position).map((c) => c.name);
  expect(names).toEqual(['b', 'a', 'c']);
});

const photoCard: Card = { ...sampleCards[0], id: 'foto', barcode: null, front: 'p.jpg' };
const files = { 'p.jpg': new Uint8Array([1, 2]) };

test('restoring with "add" keeps what you have', () => {
  let store = restart();
  store.restoreCards([sampleCards[0]], {}, 'add');
  store.updateCard('jumbo', { name: 'Mijn Jumbo' });
  expect(store.restoreCards([sampleCards[0], photoCard], files, 'add')).toEqual({ added: 1, skipped: 1 });
  store = restart();
  expect(store.getState().cards.map((c) => c.name).sort()).toEqual(['Jumbo', 'Mijn Jumbo']);
  expect(mockPhotos.has('p.jpg')).toBe(true);
});

test('restoring with "replace" gives exactly the backup', () => {
  let store = restart();
  mockPhotos.set('old.jpg', new Uint8Array());
  store.addCard({ ...input, front: 'old.jpg' });
  store.restoreCards([...sampleCards, photoCard], files, 'replace');
  store = restart();
  const byId = (a: Card, b: Card) => a.id.localeCompare(b.id);
  expect([...store.getState().cards].sort(byId)).toEqual([...sampleCards, photoCard].sort(byId));
  expect([...mockPhotos.keys()]).toEqual(['p.jpg']);
});
