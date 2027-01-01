import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { placeLabel } from '@/cards/place';
import type { Card } from '@/cards/types';
import { useStrings } from '@/i18n';
import { cardColors, useTheme } from '@/theme/colors';

import { CardFace } from './CardFace';
import { Icon } from './Icon';
import { Txt } from './Txt';

/** Height divided by width of a real plastic card (85.6 x 54 mm). */
export const CARD_RATIO = 54 / 85.6;

interface Props {
  card: Card;
  width: number;
  /** Gets the place on screen, so the open card can grow out of it. */
  onOpen: (card: Card, from: { x: number; y: number; width: number }) => void;
}

/** With a photo the card speaks for itself. Without one it shows its name on its colour. */
export function CardTile({ card, width, onOpen }: Props) {
  const theme = useTheme();
  const t = useStrings();
  const tile = useRef<ComponentRef<typeof View>>(null);
  const { ink } = cardColors[card.color];
  const place = placeLabel(card, t);

  return (
    <View ref={tile} collapsable={false} style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.openCard(card.name || t.unnamed)}${card.physical ? `. ${t.bringIt}${place ? `: ${place}` : ''}` : ''}`}
        onPress={() => {
          if (!tile.current) return onOpen(card, { x: 0, y: 0, width });
          tile.current.measureInWindow((x, y) => onOpen(card, { x: Math.round(x), y: Math.round(y), width }));
        }}
        style={({ pressed }) => [
          styles.card,
          { minHeight: Math.round(width * CARD_RATIO), borderColor: theme.cardEdge, opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <CardFace card={card} />
        {card.front ? null : (
          <>
            <Txt variant="title" numberOfLines={2} style={[styles.name, { color: ink }]}>{card.name}</Txt>
            {card.note && !card.physical ? <Txt variant="small" numberOfLines={1} style={{ color: ink }}>{card.note}</Txt> : null}
          </>
        )}
        {card.physical ? (
          <View style={styles.place}>
            <Icon name="pin" size={14} color="#F7F8F7" />
            <Txt variant="small" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.placeText}>{place ?? t.physicalShort}</Txt>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { justifyContent: 'space-between', padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  // Always readable, whatever the photo behind it looks like.
  place: { position: 'absolute', left: 6, bottom: 6, maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#0B1D33', borderRadius: 5, paddingLeft: 6, paddingRight: 9, paddingVertical: 3 },
  placeText: { color: '#F7F8F7', flexShrink: 1 },
  name: { fontSize: 22, lineHeight: 26 },
});
