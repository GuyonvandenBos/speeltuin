// Only for looking at the design in a browser.
import { useImperativeHandle, type Ref } from 'react';

import type { PhotoReaderHandle } from './PhotoReader';

export type { PhotoReaderHandle };

export function PhotoReader({ ref }: { ref: Ref<PhotoReaderHandle> }) {
  useImperativeHandle(ref, () => ({ read: async () => [] }));
  return null;
}
