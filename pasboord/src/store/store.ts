import { useSyncExternalStore } from 'react';

import type { Card, CardInput } from '@/cards/types';
import { photos } from '@/photos/photos';

import type { Settings } from './settings';
import { storage } from './storage';

interface State { cards: Card[]; settings: Settings }

let state: State | undefined;
const listeners = new Set<() => void>();

export const getState = (): State =>
  (state ??= { cards: storage.loadCards(), settings: storage.loadSettings() });

function set(next: Partial<State>) {
  state = { ...getState(), ...next };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useCards = () => useSyncExternalStore(subscribe, () => getState().cards);
export const useSettings = () => useSyncExternalStore(subscribe, () => getState().settings);

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const nextPosition = () => Math.max(-1, ...getState().cards.map((c) => c.position)) + 1;

/** Writes to disk first, so the screen never shows something that was not saved. */
function put(changed: Card[], removeIds: string[] = []) {
  storage.saveCards(changed, removeIds);
  const byId = new Map(changed.map((c) => [c.id, c]));
  const kept = getState().cards.filter((c) => !removeIds.includes(c.id));
  const known = new Set(kept.map((c) => c.id));
  set({ cards: [...kept.map((c) => byId.get(c.id) ?? c), ...changed.filter((c) => !known.has(c.id))] });
}

const find = (id: string) => getState().cards.find((c) => c.id === id);

function removeUnusedPhotos(before: (string | null)[]) {
  const used = new Set(getState().cards.flatMap((c) => [c.front, c.back]));
  for (const name of before) if (name && !used.has(name)) photos.remove(name);
}

export function addCard(input: CardInput): Card {
  const card: Card = { ...input, id: newId(), position: nextPosition(), timesUsed: 0 };
  put([card]);
  return card;
}

export function updateCard(id: string, input: Partial<CardInput>) {
  const card = find(id);
  if (!card) return;
  const next = { ...card, ...input };
  // A new favourite goes to the end of the row.
  if (next.favourite && !card.favourite) next.position = nextPosition();
  put([next]);
  removeUnusedPhotos([card.front, card.back]);
}

export function deleteCard(id: string) {
  const card = find(id);
  if (!card) return;
  put([], [id]);
  removeUnusedPhotos([card.front, card.back]);
}

export function countUse(id: string) {
  const card = find(id);
  if (card) put([{ ...card, timesUsed: card.timesUsed + 1 }]);
}

export function orderFavourites(ids: string[]) {
  put(ids.flatMap((id, position) => {
    const card = find(id);
    return card ? [{ ...card, position }] : [];
  }));
}

export function changeSettings(change: Partial<Settings>) {
  const settings = { ...getState().settings, ...change };
  storage.saveSettings(settings);
  set({ settings });
}

/** "add" leaves cards you already have alone. "replace" first removes everything that is not in the backup. */
export function restoreCards(cards: Card[], files: Record<string, Uint8Array>, mode: 'add' | 'replace') {
  const old = getState().cards;
  const have = new Set(old.map((c) => c.id));
  const incoming = mode === 'replace' ? cards : cards.filter((c) => !have.has(c.id));
  // Photos first: if the phone is full, this fails while the old cards are still untouched.
  for (const c of incoming) for (const name of [c.front, c.back]) if (name) photos.write(name, files[name]);

  if (mode === 'replace') {
    const keep = new Set(incoming.map((c) => c.id));
    put(incoming, old.filter((c) => !keep.has(c.id)).map((c) => c.id));
    removeUnusedPhotos(old.flatMap((c) => [c.front, c.back]));
  } else {
    const start = nextPosition();
    put(incoming.map((c) => ({ ...c, position: start + c.position })));
  }
  return { added: incoming.length, skipped: cards.length - incoming.length };
}
