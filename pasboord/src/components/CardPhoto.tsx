import { Image } from 'react-native';

import { photos } from '@/photos/photos';
import { usePhotoRatio } from '@/photos/usePhotoRatio';

interface Props { name: string; label: string; width: number; maxHeight?: number }

/** Shows a stored photo in its own shape, so nothing is cut off. */
export function CardPhoto({ name, label, width, maxHeight = Infinity }: Props) {
  const ratio = usePhotoRatio(name);
  return (
    <Image
      source={{ uri: photos.uri(name) }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: Math.min(width, maxHeight * ratio), aspectRatio: ratio, borderRadius: 12, alignSelf: 'center' }}
    />
  );
}
