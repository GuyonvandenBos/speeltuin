import type { Checklist } from './types';

const FORGET_AFTER = 12 * 60 * 60 * 1000;

export const resetTicks = (list: Checklist): Checklist =>
  ({ ...list, tickedAt: null, items: list.items.map((i) => ({ ...i, checked: false })) });

/** Ticks belong to one occasion. Half a day later the list starts fresh, also when it was never finished. */
export const freshen = (list: Checklist, now: number): Checklist =>
  list.tickedAt !== null && now - list.tickedAt > FORGET_AFTER ? resetTicks(list) : list;

export function toggle(list: Checklist, itemId: string, now: number): Checklist {
  const current = freshen(list, now);
  return {
    ...current,
    tickedAt: now,
    items: current.items.map((i) => (i.id === itemId ? { ...i, checked: !i.checked } : i)),
  };
}

export const isDone = (list: Checklist) => list.items.length > 0 && list.items.every((i) => i.checked);
