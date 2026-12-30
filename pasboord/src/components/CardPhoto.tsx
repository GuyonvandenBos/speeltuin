import { useState } from 'react';
import { Image } from 'react-native';

import { photos } from '@/photos/photos';

/** Shows a stored photo in its own shape, so nothing is cut off. */
export function CardPhoto({ name, label }: { name: string; label: string }) {
  const [ratio, setRatio] = useState(85.6 / 54);
  return (
    <Image
      source={{ uri: photos.uri(name) }}
      accessibilityLabel={label}
      onLoad={({ nativeEvent: { source } }) => source?.height && setRatio(source.width / source.height)}
      style={{ width: '100%', aspectRatio: ratio, borderRadius: 10 }}
    />
  );
}
