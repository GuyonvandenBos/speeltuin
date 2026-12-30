import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Card } from '@/cards/types';
import { useStrings } from '@/i18n';
import { cardColors, useTheme } from '@/theme/colors';

import { Txt } from './Txt';

/** A card on the home screen. Reports its height on screen, so the open card can start from there. */
export function CardTile({ card, onOpen }: { card: Card; onOpen: (card: Card, y: number) => void }) {
  const theme = useTheme();
  const t = useStrings();
  const tile = useRef<ComponentRef<typeof View>>(null);
  const { fill, ink } = cardColors[card.color];

  return (
    <View ref={tile} collapsable={false} style={styles.outer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.openCard(card.name)}
        onPress={() => {
          if (!tile.current) return onOpen(card, 0);
          tile.current.measureInWindow((_x, y) => onOpen(card, y));
        }}
        style={({ pressed }) => [styles.tile, { backgroundColor: fill, borderColor: theme.cardEdge, opacity: pressed ? 0.75 : 1 }]}
      >
        <Txt variant="title" numberOfLines={2} style={{ color: ink }}>{card.name}</Txt>
        {card.note ? <Txt variant="small" numberOfLines={1} style={{ color: ink }}>{card.note}</Txt> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 16, paddingBottom: 8 },
  tile: { minHeight: 80, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
});
