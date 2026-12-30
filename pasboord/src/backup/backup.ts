import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { barcodeTypes, type Barcode, type BarcodeType } from '@/barcode/types';
import type { Card } from '@/cards/types';
import { cardColors, type CardColor } from '@/theme/colors';

const FORMAT = 'pasboord-backup';
const VERSION = 1;

export type BackupProblem = 'not-a-backup' | 'too-new' | 'damaged';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

/** One ordinary zip file: cards.json plus the photos, so it can still be opened without this app. */
export function packBackup(cards: Card[], readPhoto: (name: string) => Uint8Array, now = new Date()): Uint8Array {
  const files: Zippable = {
    'cards.json': strToU8(
      JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), cards }, null, 2),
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

export function unpackBackup(bytes: Uint8Array): { cards: Card[]; photos: Record<string, Uint8Array> } {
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
    const c = (value ?? {}) as Record<string, unknown>;
    return {
      id: text(c.id),
      name: text(c.name),
      note: text(c.note),
      color: Object.hasOwn(cardColors, text(c.color)) ? (c.color as CardColor) : 'navy',
      barcode: readBarcode(c.barcode),
      front: readPhoto(c.front),
      back: readPhoto(c.back),
      favourite: c.favourite === true,
      position: count(c.position),
      timesUsed: count(c.timesUsed),
    };
  });
  if (new Set(cards.map((c) => c.id)).size !== cards.length) throw damaged();
  return { cards, photos };
}
