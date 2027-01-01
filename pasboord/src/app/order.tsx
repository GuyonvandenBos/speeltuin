import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { splitCards } from '@/cards/order';
import type { Card } from '@/cards/types';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { CardFace } from '@/components/CardFace';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useStrings } from '@/i18n';
import { getState, orderFavourites } from '@/store/store';
import { useTheme } from '@/theme/colors';

const ROW = 68;

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export default function Order() {
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState(() => splitCards(getState().cards).favourites);
  const [drag, setDrag] = useState<{ id: string; start: number; offset: number } | null>(null);

  const shift = (id: string, to: number) => {
    const from = list.findIndex((c) => c.id === id);
    const target = Math.min(Math.max(to, 0), list.length - 1);
    if (from === target) return;
    feel.tick();
    setList(move(list, from, target));
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 24 }}>
        <Txt variant="display" accessibilityRole="header">{t.orderTitle}</Txt>
        <Txt muted style={{ paddingTop: 8, paddingBottom: 18 }}>{t.orderBody}</Txt>
        {list.map((card, index) => (
          <Row
            key={card.id}
            card={card}
            // The row stays under the finger while the others make room for it.
            lift={drag?.id === card.id ? drag.offset - (index - drag.start) * ROW : null}
            onStart={() => setDrag({ id: card.id, start: index, offset: 0 })}
            onMove={(offset) => {
              if (!drag) return;
              setDrag({ ...drag, offset });
              shift(card.id, drag.start + Math.round(offset / ROW));
            }}
            onEnd={() => setDrag(null)}
            onStep={(step) => shift(card.id, index + step)}
          />
        ))}
      </ScrollView>
      <BottomBar>
        <Button label={t.cancel} onPress={() => router.back()} />
        <Button
          kind="primary"
          label={t.done}
          style={{ flex: 1 }}
          onPress={() => {
            orderFavourites(list.map((c) => c.id));
            router.back();
          }}
        />
      </BottomBar>
    </View>
  );
}

interface RowProps {
  card: Card;
  lift: number | null;
  onStart: () => void;
  onMove: (offset: number) => void;
  onEnd: () => void;
  onStep: (step: 1 | -1) => void;
}

function Row({ card, lift, onStart, onMove, onEnd, onStep }: RowProps) {
  const t = useStrings();
  const theme = useTheme();
  const name = card.name || t.unnamed;
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 1,
    onActivate: onStart,
    onUpdate: (e) => onMove(e.translationY),
    onFinalize: onEnd,
  });
  return (
    <View
      accessible
      accessibilityLabel={name}
      accessibilityActions={[{ name: 'up', label: t.moveUp }, { name: 'down', label: t.moveDown }]}
      onAccessibilityAction={({ nativeEvent }) => onStep(nativeEvent.actionName === 'up' ? -1 : 1)}
      style={[
        styles.row,
        { backgroundColor: theme.field, borderColor: theme.line },
        lift !== null && { transform: [{ translateY: lift }, { scale: 1.03 }], zIndex: 1 },
      ]}
    >
      <View style={[styles.face, { borderColor: theme.cardEdge }]}><CardFace card={card} /></View>
      <Txt variant="strong" numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ flex: 1 }}>{name}</Txt>
      <GestureDetector gesture={pan}>
        <View style={styles.handle} collapsable={false}><Icon name="handle" color={theme.text} /></View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: ROW - 8, marginBottom: 8, borderRadius: 8, borderWidth: 1, paddingLeft: 8, gap: 12, flexDirection: 'row', alignItems: 'center' },
  face: { width: 70, height: 44, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  handle: { width: 60, height: '100%', alignItems: 'center', justifyContent: 'center' },
});
