import { getLocales } from 'expo-localization';

import { en, nl, type Strings } from './strings';

/** Dutch on a Dutch phone, English everywhere else. */
export function useStrings(): Strings {
  return getLocales()[0]?.languageCode === 'nl' ? nl : en;
}
