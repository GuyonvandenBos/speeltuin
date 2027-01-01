import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { photos } from './photos';

// A photo never changes: a turned or new one gets a new name. So measuring once is enough.
const known = new Map<string, number>();

/** Width divided by height. Until it is measured, the shape of a plastic card. */
export function usePhotoRatio(name: string | null): number {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!name || known.has(name)) return;
    Image.getSize(
      photos.uri(name),
      (width, height) => {
        if (!width || !height) return;
        known.set(name, width / height);
        refresh((n) => n + 1);
      },
      () => {},
    );
  }, [name]);
  return (name && known.get(name)) || 85.6 / 54;
}
