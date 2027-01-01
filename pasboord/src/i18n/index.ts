import { useSettings } from '@/store/store';

import { stringsFor } from './language';
import type { Strings } from './strings';

export function useStrings(): Strings {
  return stringsFor(useSettings());
}
