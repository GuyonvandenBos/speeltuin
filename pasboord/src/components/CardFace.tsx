import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View } from 'react-native';

import type { Card } from '@/cards/types';
import { photos } from '@/photos/photos';
import { usePhotoRatio } from '@/photos/usePhotoRatio';
import { cardColors, useTheme } from '@/theme/colors';

/** Fills its parent with what the card looks like: its own photo, or else its colour. */
export function CardFace({ card }: { card: Pick<Card, 'front' | 'color'> }) {
  const theme = useTheme();
  const upright = usePhotoRatio(card.front) < 1.15;
  const { fill, fade } = cardColors[card.color];

  if (!card.front) {
    return <LinearGradient colors={[fill, fade]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.field }]}>
      <Image
        source={{ uri: photos.uri(card.front) }}
        // An upright card is shown whole instead of cut off at the top and bottom.
        resizeMode={upright ? 'contain' : 'cover'}
        // Slightly larger, so the table does not show at the rounded corners of the card.
        style={[StyleSheet.absoluteFill, !upright && { transform: [{ scale: 1.03 }] }]}
      />
    </View>
  );
}
