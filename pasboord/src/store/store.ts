import { useSyncExternalStore } from 'react';

import type { Backup } from '@/backup/backup';
import type { Card, CardInput } from '@/cards/types';
import { stringsFor } from '@/i18n/language';
import { defaultLists } from '@/lists/defaults';
import { resetTicks, toggle } from '@/lists/ticks';
import type { Checklist, ChecklistInput } from '@/lists/types';
import { photos } from '@/photos/photos';

import type { Settings } from './settings';
import { storage, type Change } from './storage';

export interface State { cards: Card[]; lists: Checklist[]; settings: Settings }

let state: State | undefined;
const listeners = new Set<() => void>();

function load(): State {
  const settings = storage.loadSettings();
  const cards = storage.loadCards();
  if (settings.listsAdded) return { cards, lists: storage.loadLists(), settings };
  const lists = defaultLists(cards, stringsFor(settings));
  const ready = { ...settings, listsAdded: true };
  storage.save({ lists });
  storage.saveSettings(ready);
  return { cards, lists, settings: ready };
}

export const getState = (): State => (state ??= load());

function set(next: Partial<State>) {
  state = { ...getState(), ...next };
  listeners.forEach((l) => l());
}

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useCards = () => useSyncExternalStore(subscribe, () => getState().cards);
export const useLists = () => useSyncExternalStore(subscribe, () => getState().lists);
export const useSettings = () => useSyncExternalStore(subscribe, () => getState().settings);

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const nextPosition = () => Math.max(-1, ...getState().cards.map((c) => c.position)) + 1;

/** Writes to disk first, so the screen never shows something that was not saved. */
function put(change: Change) {
  storage.save(change);
  const { cards = [], removeCards = [], lists = getState().lists } = change;
  const byId = new Map(cards.map((c) => [c.id, c]));
  const kept = getState().cards.filter((c) => !removeCards.includes(c.id));
  const known = new Set(kept.map((c) => c.id));
  set({ cards: [...kept.map((c) => byId.get(c.id) ?? c), ...cards.filter((c) => !known.has(c.id))], lists });
}

const find = (id: string) => getState().cards.find((c) => c.id === id);

function removeUnusedPhotos(before: (string | null)[]) {
  const used = new Set(getState().cards.flatMap((c) => [c.front, c.back]));
  for (const name of before) if (name && !used.has(name)) photos.remove(name);
}

/** You still have to bring it, so a deleted card stays on its lists, as words. */
const detach = (lists: Checklist[], gone: Card[]): Checklist[] =>
  lists.map((list) => ({
    ...list,
    items: list.items.map((item) => {
      const card = gone.find((c) => c.id === item.cardId);
      return card ? { ...item, cardId: null, text: card.name || item.text, home: card.home, homeText: card.homeText } : item;
    }),
  }));

// Cards

export function addCard(input: CardInput): Card {
  const card: Card = { ...input, id: newId(), position: nextPosition(), timesUsed: 0 };
  put({ cards: [card] });
  return card;
}

export function updateCard(id: string, input: Partial<CardInput>) {
  const card = find(id);
  if (!card) return;
  const next = { ...card, ...input };
  // A new favourite goes to the end of the row.
  if (next.favourite && !card.favourite) next.position = nextPosition();
  put({ cards: [next] });
  removeUnusedPhotos([card.front, card.back]);
}

export function deleteCard(id: string) {
  const card = find(id);
  if (!card) return;
  put({ removeCards: [id], lists: detach(getState().lists, [card]) });
  removeUnusedPhotos([card.front, card.back]);
}

export function countUse(id: string) {
  const card = find(id);
  if (card) put({ cards: [{ ...card, timesUsed: card.timesUsed + 1 }] });
}

export function orderFavourites(ids: string[]) {
  put({
    cards: ids.flatMap((id, position) => {
      const card = find(id);
      return card ? [{ ...card, position }] : [];
    }),
  });
}

// Lists

const putList = (id: string, change: (list: Checklist) => Checklist) =>
  put({ lists: getState().lists.map((l) => (l.id === id ? change(l) : l)) });

export function addList(input: ChecklistInput): Checklist {
  const list: Checklist = { ...input, id: newId(), tickedAt: null, untouched: false };
  put({ lists: [...getState().lists, list] });
  return list;
}

export const updateList = (id: string, input: ChecklistInput) =>
  putList(id, (l) => ({ ...l, ...input, untouched: false }));

export const deleteList = (id: string) => put({ lists: getState().lists.filter((l) => l.id !== id) });

export const tick = (id: string, itemId: string, now = Date.now()) => putList(id, (l) => toggle(l, itemId, now));

export const resetList = (id: string) => putList(id, resetTicks);

// Settings and backup

export function changeSettings(change: Partial<Settings>) {
  const settings = { ...getState().settings, ...change };
  storage.saveSettings(settings);
  set({ settings });
}

/**
 * "add" leaves the cards and lists you have alone. "replace" first removes everything that is not in
 * the backup. Backups from before there were lists leave the lists as they are.
 */
export function restoreBackup({ cards, lists, photos: files }: Backup, mode: 'add' | 'replace') {
  const old = getState();
  const have = new Set(old.cards.map((c) => c.id));
  const incoming = mode === 'replace' ? cards : cards.filter((c) => !have.has(c.id));
  // Photos first: if the phone is full, this fails while the old cards are still untouched.
  for (const c of incoming) for (const name of [c.front, c.back]) if (name) photos.write(name, files[name]);

  if (mode === 'replace') {
    const keep = new Set(incoming.map((c) => c.id));
    const gone = old.cards.filter((c) => !keep.has(c.id));
    put({ cards: incoming, removeCards: gone.map((c) => c.id), lists: lists ?? detach(old.lists, gone) });
    removeUnusedPhotos(old.cards.flatMap((c) => [c.front, c.back]));
  } else {
    const start = nextPosition();
    const own = old.lists.filter((l) => !l.untouched || !lists?.some((n) => n.id === l.id));
    const ownIds = new Set(own.map((l) => l.id));
    put({
      cards: incoming.map((c) => ({ ...c, position: start + c.position })),
      lists: lists ? [...own, ...lists.filter((l) => !ownIds.has(l.id))] : old.lists,
    });
  }
  return { added: incoming.length, skipped: cards.length - incoming.length };
}
