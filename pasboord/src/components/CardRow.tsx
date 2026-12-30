import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Card } from '@/cards/types';
import { Flag } from '@/flags/Flag';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/colors';

import { FLAG_SMALL, FLAG_X, HALYARD_X } from './hoist';
import { Txt } from './Txt';

/** One flag on the line. Neighbours nearly touch, like a real hoist. */
export function CardRow({ card, onOpen }: { card: Card; onOpen: (card: Card, flagY: number) => void }) {
  const theme = useTheme();
  const t = useStrings();
  const flag = useRef<ComponentRef<typeof View>>(null);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.openCard(card.name)}
      onPress={() => {
        if (!flag.current) return onOpen(card, 0);
        flag.current.measureInWindow((_x, y) => onOpen(card, y));
      }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View style={[styles.clip, styles.clipTop, { backgroundColor: theme.halyard }]} />
      <View style={[styles.clip, styles.clipBottom, { backgroundColor: theme.halyard }]} />
      <View ref={flag} collapsable={false} style={styles.flag}>
        <Flag id={card.flag} height={FLAG_SMALL} />
      </View>
      <View style={styles.text}>
        <Txt variant="title" numberOfLines={2}>{card.name}</Txt>
        {card.note ? <Txt variant="small" muted numberOfLines={1}>{card.note}</Txt> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: FLAG_SMALL + 8, paddingLeft: FLAG_X, paddingRight: 20 },
  // Wide enough for a letter flag. Number pennants are longer and keep their own width.
  flag: { minWidth: (FLAG_SMALL * 4) / 3 },
  text: { flex: 1, paddingLeft: 18, paddingVertical: 6 },
  clip: { position: 'absolute', left: HALYARD_X, width: FLAG_X - HALYARD_X, height: 2 },
  clipTop: { top: 8 },
  clipBottom: { bottom: 8 },
});
