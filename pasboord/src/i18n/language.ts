import { getLocales } from 'expo-localization';

import type { Settings } from '@/store/settings';

import { en, nl, type Strings } from './strings';

/** The language from the settings, or else Dutch on a Dutch phone and English everywhere else. */
export function stringsFor({ language }: Pick<Settings, 'language'>): Strings {
  const code = language === 'auto' ? getLocales()[0]?.languageCode : language;
  return code === 'nl' ? nl : en;
}
