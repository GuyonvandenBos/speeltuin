import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { mayNotify, openPhoneSettings } from '@/lists/notify';
import { describeReminder, isPast } from '@/lists/reminders';
import { freshen } from '@/lists/ticks';
import { useLists } from '@/store/store';
import { useTheme } from '@/theme/colors';

export default function Lists() {
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const scrollFeel = useScrollFeel();
  const lists = useLists();
  const [now, setNow] = useState(() => new Date());
  const [muted, setMuted] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      mayNotify().then((ok) => setMuted(!ok));
    }, []),
  );
  const waiting = lists.some((l) => l.reminder && !isPast(l.reminder, now));

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView {...scrollFeel} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <Txt variant="display" accessibilityRole="header" style={{ paddingHorizontal: 4, paddingBottom: 10 }}>{t.lists}</Txt>

        {muted && waiting ? (
          <View style={[styles.off, { borderColor: theme.danger }]}>
            <Txt>{t.notificationsOff}</Txt>
            <Button label={t.turnOn} onPress={openPhoneSettings} />
          </View>
        ) : null}

        {lists.map((stored) => {
          const list = freshen(stored, now.getTime());
          const ticked = list.items.filter((i) => i.checked).length;
          return (
            <Pressable
              key={list.id}
              accessibilityRole="button"
              accessibilityLabel={`${t.openList(list.name)}. ${t.itemCount(list.items.length)}. ${describeReminder(list.reminder, t, now)}`}
              onPress={() => router.push({ pathname: '/list/[id]', params: { id: list.id } })}
              style={({ pressed }) => [styles.row, { backgroundColor: theme.field, borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.top}>
                <Txt variant="title" style={{ flex: 1 }}>{list.name}</Txt>
                <Txt muted>{ticked ? t.ticked(ticked, list.items.length) : t.itemCount(list.items.length)}</Txt>
              </View>
              <View style={styles.reminder}>
                <Icon name="bell" size={18} color={list.reminder && !isPast(list.reminder, now) ? theme.text : theme.muted} />
                <Txt variant="small" muted={!list.reminder} style={{ flex: 1 }}>{describeReminder(list.reminder, t, now)}</Txt>
              </View>
            </Pressable>
          );
        })}

        {lists.length === 0 ? (
          <View style={{ paddingHorizontal: 4, paddingTop: 12, gap: 6 }}>
            <Txt variant="title">{t.noLists}</Txt>
            <Txt muted>{t.noListsBody}</Txt>
          </View>
        ) : null}
      </ScrollView>
      <BottomBar>
        <Button label={t.cards} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Button kind="primary" label={t.newList} onPress={() => router.push('/list-edit')} style={{ flex: 1 }} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
  row: { borderWidth: 1, borderRadius: 10, padding: 16, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  off: { borderWidth: 1, borderRadius: 10, padding: 16, gap: 12 },
});
