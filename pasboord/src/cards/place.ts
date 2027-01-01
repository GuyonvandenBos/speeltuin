import type { Strings } from '@/i18n/strings';

export const homes = ['keyring', 'wallet', 'car', 'gymbag', 'passport', 'custom'] as const;
export type Home = (typeof homes)[number];

/** Where something physical lives. `homeText` is only used with "custom". */
export interface Place { home: Home | null; homeText: string }

export const noPlace: Place = { home: null, homeText: '' };

export function placeLabel({ home, homeText }: Place, t: Strings): string | null {
  if (home === 'custom') return homeText || null;
  return home && t.homes[home];
}
