import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { CardFace } from '@/components/CardFace';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { describeItem } from '@/lists/reminders';
import { freshen, isDone, toggle } from '@/lists/ticks';
import { resetList, tick, useCards, useLists } from '@/store/store';
import { useTheme } from '@/theme/colors';

/** The list as you use it, standing at the door: big, and one tap per thing. */
export default function OpenList() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const scrollFeel = useScrollFeel();
  const cards = useCards();
  const stored = useLists().find((l) => l.id === id);

  // Looks at the clock again when you come back to the app the next morning.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setNow(Date.now()));
    return () => sub.remove();
  }, []);

  if (!stored) return null;
  const list = freshen(stored, now);
  const done = isDone(list);
  const started = list.items.some((i) => i.checked);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const press = (itemId: string) => {
    const time = Date.now();
    if (isDone(toggle(list, itemId, time))) feel.success();
    else feel.tick();
    tick(list.id, itemId, time);
    setNow(time);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView {...scrollFeel} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <Txt variant="display" accessibilityRole="header" style={{ paddingHorizontal: 4, paddingBottom: 8 }}>{list.name}</Txt>
        {list.items.length === 0 ? <Txt muted style={{ paddingHorizontal: 4 }}>{t.emptyList}</Txt> : null}

        {list.items.map((item) => {
          const { card, name, place } = describeItem(item, cards, t);
          return (
            <View key={item.id} style={[styles.row, { backgroundColor: item.checked ? 'transparent' : theme.field, borderColor: theme.line }]}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.checked }}
                accessibilityLabel={place ? `${name}, ${place}` : name}
                onPress={() => press(item.id)}
                style={({ pressed }) => [styles.press, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={[styles.box, { borderColor: theme.text, backgroundColor: item.checked ? theme.text : 'transparent' }]}>
                  {item.checked ? <Icon name="check" color={theme.background} size={26} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="title" muted={item.checked} style={item.checked && styles.struck}>{name}</Txt>
                  {place ? <Txt muted>{place}</Txt> : null}
                </View>
              </Pressable>
              {card ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.showCard(name)}
                  hitSlop={8}
                  onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}
                  style={[styles.face, { borderColor: theme.cardEdge, opacity: item.checked ? 0.5 : 1 }]}
                >
                  <CardFace card={card} />
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {done ? <Txt variant="title" accessibilityLiveRegion="polite" style={styles.done}>{t.allDone}</Txt> : null}
        {started && !done ? <Button label={t.startAgain} onPress={() => { feel.tick(); resetList(list.id); }} style={{ marginTop: 6 }} /> : null}
      </ScrollView>

      <BottomBar>
        <Button icon="pencil" label={t.editList} onPress={() => router.push({ pathname: '/list-edit', params: { id: list.id } })} />
        <Button
          kind="primary"
          label={done ? t.done : t.close}
          // Done with this occasion: next time the list starts empty again.
          onPress={() => { if (done) resetList(list.id); close(); }}
          style={{ flex: 1 }}
        />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 10, paddingRight: 14 },
  press: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 84, paddingVertical: 14, paddingLeft: 16, paddingRight: 10 },
  box: { width: 38, height: 38, borderWidth: 2.5, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  struck: { textDecorationLine: 'line-through' },
  face: { width: 76, height: 48, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  done: { textAlign: 'center', paddingVertical: 18 },
});
