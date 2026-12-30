import { getLocales } from 'expo-localization';

import { useSettings } from '@/store/store';

import { en, nl, type Strings } from './strings';

/** The language from the settings, or else Dutch on a Dutch phone and English everywhere else. */
export function useStrings(): Strings {
  const { language } = useSettings();
  const code = language === 'auto' ? getLocales()[0]?.languageCode : language;
  return code === 'nl' ? nl : en;
}
