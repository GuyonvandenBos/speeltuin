import type { Card } from '@/cards/types';
import { sampleCards, sampleLists } from '@/testing/samples';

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
const input = { name: 'Jumbo', note: '', color: 'yellow' as const, barcode: { type: 'ean13' as const, data: '2612345678905' }, front: null, back: null, favourite: false, physical: false, home: null, homeText: '' };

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
  expect(store.getState().settings).toEqual({ language: 'nl', applePayTip: true, haptics: true, listsAdded: true });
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
  store.restoreBackup({ cards: [sampleCards[0]], lists: null, photos: {} }, 'add');
  store.updateCard('jumbo', { name: 'Mijn Jumbo' });
  expect(store.restoreBackup({ cards: [sampleCards[0], photoCard], lists: null, photos: files }, 'add')).toEqual({ added: 1, skipped: 1 });
  store = restart();
  expect(store.getState().cards.map((c) => c.name).sort()).toEqual(['Jumbo', 'Mijn Jumbo']);
  expect(mockPhotos.has('p.jpg')).toBe(true);
});

test('restoring with "replace" gives exactly the backup', () => {
  let store = restart();
  mockPhotos.set('old.jpg', new Uint8Array());
  store.addCard({ ...input, front: 'old.jpg' });
  store.restoreBackup({ cards: [...sampleCards, photoCard], lists: sampleLists, photos: files }, 'replace');
  store = restart();
  const byId = (a: Card, b: Card) => a.id.localeCompare(b.id);
  expect([...store.getState().cards].sort(byId)).toEqual([...sampleCards, photoCard].sort(byId));
  expect([...mockPhotos.keys()]).toEqual(['p.jpg']);
  expect(store.getState().lists).toEqual(sampleLists);
});

test('cards from phase 1 survive the update, and those without a barcode become physical', () => {
  // Exactly the database that is on the phone now.
  const { DatabaseSync } = jest.requireActual('node:sqlite');
  const db = (mockFile.db = new DatabaseSync(':memory:')) as import('node:sqlite').DatabaseSync;
  db.exec(`CREATE TABLE cards (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, note TEXT NOT NULL, color TEXT NOT NULL,
    barcode_type TEXT, barcode_data TEXT, front TEXT, back TEXT, favourite INTEGER NOT NULL, position INTEGER NOT NULL, times_used INTEGER NOT NULL);
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
    INSERT INTO cards VALUES ('a', 'Jumbo', 'x', 'yellow', 'ean13', '0012345678905', 'f.jpg', NULL, 1, 3, 12);
    INSERT INTO cards VALUES ('b', 'Afvalpas', '', 'green', NULL, NULL, 'g.jpg', NULL, 0, 4, 2);
    INSERT INTO settings VALUES (1, '{"language":"nl","applePayTip":false,"haptics":true}');
    PRAGMA user_version = 1;`);
  let store = restart();
  const check = () => {
    const { cards, lists, settings } = store.getState();
    expect(cards).toEqual([
      { id: 'a', name: 'Jumbo', note: 'x', color: 'yellow', barcode: { type: 'ean13', data: '0012345678905' }, front: 'f.jpg', back: null, favourite: true, position: 3, timesUsed: 12, physical: false, home: null, homeText: '' },
      { id: 'b', name: 'Afvalpas', note: '', color: 'green', barcode: null, front: 'g.jpg', back: null, favourite: false, position: 4, timesUsed: 2, physical: true, home: null, homeText: '' },
    ]);
    expect(settings).toMatchObject({ language: 'nl', applePayTip: false });
    expect(lists.map((l) => l.name)).toEqual(['Vakantie', 'Afval wegbrengen', 'Werk']);
    expect(lists[0].items).toHaveLength(4);
    // The cards that were already there are on the lists.
    expect([lists[1].items[0].cardId, lists[2].items[0].cardId]).toEqual(['b', 'a']);
  };
  check();
  store = restart();
  check();
});

test('a deleted list stays away, also after a restart', () => {
  let store = restart();
  store.deleteList('trash');
  store = restart();
  expect(store.getState().lists.map((l) => l.id)).toEqual(['holiday', 'work']);
});

test('ticking is saved, and resets by hand or after half a day', () => {
  const hour = 3_600_000;
  let store = restart();
  store.tick('holiday', 'holiday-0', 1000);
  store = restart();
  const ticked = () => store.getState().lists[0].items.map((i) => i.checked);
  expect(ticked()).toEqual([true, false, false, false]);
  store.tick('holiday', 'holiday-1', 1000 + 2 * hour);
  expect(ticked()).toEqual([true, true, false, false]);
  store.tick('holiday', 'holiday-2', 1000 + 20 * hour);
  expect(ticked()).toEqual([false, false, true, false]);
  store.resetList('holiday');
  expect(ticked()).toEqual([false, false, false, false]);
});

test('a deleted card stays on the list as words, with its place', () => {
  const store = restart();
  const card = store.addCard({ ...input, name: 'Afvalpas', physical: true, home: 'car' });
  const list = store.addList({ name: 'Afval', reminder: null, items: [{ id: 'i', text: '', cardId: card.id, checked: false, home: null, homeText: '' }] });
  store.deleteCard(card.id);
  expect(store.getState().lists.find((l) => l.id === list.id)!.items[0]).toMatchObject({ cardId: null, text: 'Afvalpas', home: 'car' });
});

test('a backup replaces the standard lists on a new phone, but not your own', () => {
  let store = restart();
  store.restoreBackup({ cards: [], lists: sampleLists, photos: {} }, 'add');
  expect(store.getState().lists.map((l) => l.name).sort()).toEqual(['Taking out the trash', 'Vakantie', 'Werk']);
  store.updateList('holiday', { ...sampleLists[0], name: 'Zomer' });
  store.restoreBackup({ cards: [], lists: sampleLists, photos: {} }, 'add');
  store = restart();
  expect(store.getState().lists.map((l) => l.name).sort()).toEqual(['Taking out the trash', 'Werk', 'Zomer']);
});
