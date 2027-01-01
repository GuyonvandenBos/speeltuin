import { noPlace } from '@/cards/place';
import type { Card } from '@/cards/types';
import type { Strings } from '@/i18n/strings';

import type { Checklist } from './types';

/** The lists that come with the app. Ids are fixed, so a backup recognises them on another phone. */
export function defaultLists(cards: Card[], t: Strings): Checklist[] {
  const list = (id: string, name: string, items: { text: string; find?: RegExp }[]): Checklist => ({
    id,
    name,
    reminder: null,
    tickedAt: null,
    untouched: true,
    items: items.map(({ text, find }, i) => ({
      ...noPlace,
      id: `${id}-${i}`,
      text,
      // Uses the card itself when it is already in the app.
      cardId: (find && cards.find((c) => find.test(c.name))?.id) ?? null,
      checked: false,
    })),
  });
  const d = t.defaultLists;
  return [
    list('holiday', d.holiday, [{ text: d.healthCard }, { text: d.travelInsurance }, { text: d.passport }, { text: d.license }]),
    list('trash', d.trash, [{ text: d.wasteCard, find: /afval|container|milieu|waste|trash/i }]),
    list('work', d.work, [{ text: d.jumbo, find: /\bjumbo\b/i }]),
  ];
}
