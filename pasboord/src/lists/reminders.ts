import { placeLabel } from '@/cards/place';
import type { Card } from '@/cards/types';
import type { Strings } from '@/i18n/strings';

import type { Checklist, ListItem, Reminder } from './types';

/** Name and place of an item, looked up on the card when it is one. */
export function describeItem(item: ListItem, cards: Card[], t: Strings) {
  const card = item.cardId ? cards.find((c) => c.id === item.cardId) : undefined;
  return {
    card,
    name: (card ? card.name : item.text) || t.unnamed,
    place: card && !card.physical ? t.onPhone : placeLabel(card ?? item, t),
  };
}

export interface PlannedNotification {
  id: string;
  listId: string;
  title: string;
  body: string;
  when: { weekday: number; hour: number; minute: number } | { date: Date };
}

const MAX_NAMED = 5;

function body(list: Checklist, cards: Card[], t: Strings): string {
  if (list.items.length === 0) return t.reminderEmpty;
  const names = list.items.slice(0, MAX_NAMED).map((item) => {
    const { name, place } = describeItem(item, cards, t);
    return place ? `${name} (${place.toLowerCase()})` : name;
  });
  const rest = list.items.length - MAX_NAMED;
  return t.reminderBody(names.join(', '), Math.max(0, rest));
}

export function onceDate(r: Extract<Reminder, { kind: 'once' }>): Date {
  const [year, month, day] = r.date.split('-').map(Number);
  return new Date(year, month - 1, day, r.hour, r.minute);
}

export const isPast = (r: Reminder, now: Date) => r.kind === 'once' && onceDate(r) <= now;

/** Every notification that should be waiting on the phone right now. */
export function planReminders(lists: Checklist[], cards: Card[], t: Strings, now: Date): PlannedNotification[] {
  return lists.flatMap((list): PlannedNotification[] => {
    const r = list.reminder;
    if (!r || isPast(r, now)) return [];
    const base = { listId: list.id, title: list.name, body: body(list, cards, t) };
    if (r.kind === 'once') return [{ ...base, id: `${list.id}-once`, when: { date: onceDate(r) } }];
    return r.days.map((day) => ({
      ...base,
      id: `${list.id}-${day}`,
      // iOS counts from Sunday as 1.
      when: { weekday: (day % 7) + 1, hour: r.hour, minute: r.minute },
    }));
  });
}

export const clock = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

export const toDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function describeReminder(r: Reminder | null, t: Strings, now: Date): string {
  if (!r) return t.noReminder;
  const time = clock(r.hour, r.minute);
  if (r.kind === 'once') {
    const day = onceDate(r).toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' });
    return isPast(r, now) ? t.reminderPast(day) : t.reminderOnce(day, time);
  }
  const days = [...r.days].sort();
  const key = days.join('');
  if (key === '1234567') return t.reminderWeekly(t.everyDay, time);
  if (key === '12345') return t.reminderWeekly(t.everyWorkday, time);
  return t.reminderWeekly(t.every(days.map((d) => t.weekdayNames[d - 1])), time);
}
