import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import type { Card } from '@/cards/types';
import type { BarcodeType } from '@/barcode/types';
import type { CardColor } from '@/theme/colors';

import { defaultSettings, type Settings } from './settings';

/** Each entry brings the database one version further. Only ever add to the end. */
const migrations = [
  `CREATE TABLE cards (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    note TEXT NOT NULL,
    color TEXT NOT NULL,
    barcode_type TEXT,
    barcode_data TEXT,
    front TEXT,
    back TEXT,
    favourite INTEGER NOT NULL,
    position INTEGER NOT NULL,
    times_used INTEGER NOT NULL
  );
  CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);`,
];

interface Row {
  id: string; name: string; note: string; color: string;
  barcode_type: string | null; barcode_data: string | null;
  front: string | null; back: string | null;
  favourite: number; position: number; times_used: number;
}

let db: SQLiteDatabase | undefined;

function open(): SQLiteDatabase {
  if (db) return db;
  const fresh = openDatabaseSync('pasboord.db');
  const version = fresh.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  for (let v = version; v < migrations.length; v++) {
    fresh.withTransactionSync(() => {
      fresh.execSync(migrations[v]);
      fresh.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return (db = fresh);
}

const write = (d: SQLiteDatabase, c: Card) =>
  d.runSync('INSERT OR REPLACE INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    c.id, c.name, c.note, c.color, c.barcode?.type ?? null, c.barcode?.data ?? null,
    c.front, c.back, c.favourite ? 1 : 0, c.position, c.timesUsed,
  ]);

export const storage = {
  loadCards(): Card[] {
    return open().getAllSync<Row>('SELECT * FROM cards').map((r) => ({
      id: r.id,
      name: r.name,
      note: r.note,
      color: r.color as CardColor,
      barcode:
        r.barcode_type !== null && r.barcode_data !== null
          ? { type: r.barcode_type as BarcodeType, data: r.barcode_data }
          : null,
      front: r.front,
      back: r.back,
      favourite: r.favourite === 1,
      position: r.position,
      timesUsed: r.times_used,
    }));
  },
  loadSettings(): Settings {
    const row = open().getFirstSync<{ json: string }>('SELECT json FROM settings');
    return { ...defaultSettings, ...(row ? JSON.parse(row.json) : {}) };
  },
  /** Everything or nothing. */
  saveCards(cards: Card[], removeIds: string[] = []) {
    const d = open();
    d.withTransactionSync(() => {
      for (const id of removeIds) d.runSync('DELETE FROM cards WHERE id = ?', [id]);
      for (const card of cards) write(d, card);
    });
  },
  saveSettings(settings: Settings) {
    open().runSync('INSERT OR REPLACE INTO settings VALUES (1, ?)', [JSON.stringify(settings)]);
  },
};
