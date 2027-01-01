import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { barcodeTypes, type Barcode, type BarcodeType } from '@/barcode/types';
import { homes, type Home, type Place } from '@/cards/place';
import type { Card } from '@/cards/types';
import { resetTicks } from '@/lists/ticks';
import type { Checklist, ListItem, Reminder } from '@/lists/types';
import { cardColors, type CardColor } from '@/theme/colors';

const FORMAT = 'pasboord-backup';
/** 1: cards. 2: also whether a card is physical, where it lives, and the lists. */
const VERSION = 2;

export interface Backup {
  cards: Card[];
  /** Null for a backup from before there were lists. */
  lists: Checklist[] | null;
  photos: Record<string, Uint8Array>;
}

export type BackupProblem = 'not-a-backup' | 'too-new' | 'damaged';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

/** One ordinary zip file: cards.json plus the photos, so it can still be opened without this app. */
export function packBackup(
  { cards, lists }: { cards: Card[]; lists: Checklist[] },
  readPhoto: (name: string) => Uint8Array,
  now = new Date(),
): Uint8Array {
  const files: Zippable = {
    'cards.json': strToU8(
      JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), cards, lists: lists.map(resetTicks) }, null, 2),
    ),
  };
  for (const c of cards)
    for (const name of [c.front, c.back]) if (name) files[`photos/${name}`] = [readPhoto(name), { level: 0 }];
  return zipSync(files);
}

const damaged = () => new BackupError('damaged');

function text(value: unknown): string {
  if (typeof value !== 'string') throw damaged();
  return value;
}

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw damaged();
  return value;
}

function readBarcode(value: unknown): Barcode | null {
  if (value === null) return null;
  const { type, data } = (value ?? {}) as Record<string, unknown>;
  // Data must be text. A number would already have lost its leading zeros.
  if (!barcodeTypes.includes(type as BarcodeType)) throw damaged();
  return { type: type as BarcodeType, data: text(data) };
}

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => (value ?? {}) as Fields;

function readPlace(c: Fields): Place {
  if (c.home !== null && !homes.includes(c.home as Home)) throw damaged();
  return { home: c.home as Home | null, homeText: text(c.homeText) };
}

function within(value: unknown, min: number, max: number): number {
  const n = count(value);
  if (n < min || n > max) throw damaged();
  return n;
}

function readReminder(value: unknown): Reminder | null {
  if (value === null) return null;
  const r = fields(value);
  const time = { hour: within(r.hour, 0, 23), minute: within(r.minute, 0, 59) };
  if (r.kind === 'weekly' && Array.isArray(r.days) && r.days.length > 0) {
    return { kind: 'weekly', days: [...new Set(r.days.map((d) => within(d, 1, 7)))], ...time };
  }
  if (r.kind === 'once' && /^\d{4}-\d{2}-\d{2}$/.test(text(r.date))) return { kind: 'once', date: text(r.date), ...time };
  throw damaged();
}

function readList(value: unknown, cardIds: Set<string>): Checklist {
  const l = fields(value);
  if (!Array.isArray(l.items)) throw damaged();
  return {
    id: text(l.id),
    name: text(l.name),
    reminder: readReminder(l.reminder),
    tickedAt: null,
    untouched: l.untouched === true,
    items: l.items.map((v): ListItem => {
      const i = fields(v);
      const cardId = i.cardId === null ? null : text(i.cardId);
      return { id: text(i.id), text: text(i.text), cardId: cardId && cardIds.has(cardId) ? cardId : null, checked: false, ...readPlace(i) };
    }),
  };
}

const unique = (all: { id: string }[]) => {
  if (new Set(all.map((a) => a.id)).size !== all.length) throw damaged();
};

export function unpackBackup(bytes: Uint8Array): Backup {
  let zip: Record<string, Uint8Array>;
  let json: Record<string, unknown>;
  try {
    zip = unzipSync(bytes);
    json = JSON.parse(strFromU8(zip['cards.json']));
  } catch {
    throw new BackupError('not-a-backup');
  }
  if (json?.format !== FORMAT) throw new BackupError('not-a-backup');
  if (typeof json.version !== 'number' || !Array.isArray(json.cards)) throw damaged();
  if (json.version > VERSION) throw new BackupError('too-new');

  const old = json.version === 1;
  const photos: Record<string, Uint8Array> = {};
  const readPhoto = (value: unknown): string | null => {
    if (value === null) return null;
    const name = text(value);
    // Plain file names only, so a backup can never write outside the photo folder.
    if (!/^[\w-]+\.jpg$/.test(name) || !zip[`photos/${name}`]) throw damaged();
    photos[name] = zip[`photos/${name}`];
    return name;
  };

  const cards = json.cards.map((value): Card => {
    const c = fields(value);
    const barcode = readBarcode(c.barcode);
    return {
      id: text(c.id),
      name: text(c.name),
      note: text(c.note),
      color: Object.hasOwn(cardColors, text(c.color)) ? (c.color as CardColor) : 'navy',
      barcode,
      front: readPhoto(c.front),
      back: readPhoto(c.back),
      favourite: c.favourite === true,
      position: count(c.position),
      timesUsed: count(c.timesUsed),
      ...(old ? { physical: barcode === null, home: null, homeText: '' } : { physical: c.physical === true, ...readPlace(c) }),
    };
  });
  unique(cards);
  if (old) return { cards, lists: null, photos };
  if (!Array.isArray(json.lists)) throw damaged();
  const ids = new Set(cards.map((c) => c.id));
  const lists = json.lists.map((l) => readList(l, ids));
  unique(lists);
  return { cards, lists, photos };
}
