import { LinearGradient } from 'expo-linear-gradient';
import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Card } from '@/cards/types';
import { useStrings } from '@/i18n';
import { cardColors, useTheme } from '@/theme/colors';

import { Txt } from './Txt';

/** Height divided by width of a real plastic card (85.6 x 54 mm). */
const CARD_RATIO = 54 / 85.6;

interface Props {
  card: Card;
  width: number;
  /** Gets the place on screen, so the open card can grow out of it. */
  onOpen: (card: Card, from: { x: number; y: number; width: number }) => void;
}

export function CardTile({ card, width, onOpen }: Props) {
  const theme = useTheme();
  const t = useStrings();
  const tile = useRef<ComponentRef<typeof View>>(null);
  const { fill, fade, ink } = cardColors[card.color];

  return (
    <View ref={tile} collapsable={false} style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.openCard(card.name)}
        onPress={() => {
          if (!tile.current) return onOpen(card, { x: 0, y: 0, width });
          tile.current.measureInWindow((x, y) => onOpen(card, { x: Math.round(x), y: Math.round(y), width }));
        }}
        style={({ pressed }) => [
          styles.card,
          { minHeight: width * CARD_RATIO, borderColor: theme.cardEdge, opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <LinearGradient colors={[fill, fade]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Txt variant="title" numberOfLines={2} style={[styles.name, { color: ink }]}>{card.name}</Txt>
        {card.note ? <Txt variant="small" numberOfLines={1} style={{ color: ink }}>{card.note}</Txt> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { justifyContent: 'space-between', padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  name: { fontSize: 22, lineHeight: 26 },
});
