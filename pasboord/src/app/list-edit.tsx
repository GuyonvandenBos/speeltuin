import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { noPlace, placeLabel } from '@/cards/place';
import { splitCards } from '@/cards/order';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { CardFace } from '@/components/CardFace';
import { CARD_RATIO } from '@/components/CardTile';
import { DateField } from '@/components/DateField';
import { Field, Labelled } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { PlaceField } from '@/components/PlaceField';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { askToNotify, openPhoneSettings, syncReminders } from '@/lists/notify';
import { describeItem, isPast, onceDate, toDay } from '@/lists/reminders';
import type { ListItem, Reminder } from '@/lists/types';
import { addList, deleteList, getState, newId, updateList, useCards } from '@/store/store';
import { useTheme } from '@/theme/colors';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Tomorrow evening: a sensible start for "the evening before". */
function tomorrowEvening(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(20, 0, 0, 0);
  return d;
}

export default function EditList() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollFeel = useScrollFeel();
  const cards = useCards();
  const [list] = useState(() => getState().lists.find((l) => l.id === id));

  const [name, setName] = useState(list?.name ?? '');
  const [items, setItems] = useState<ListItem[]>(list?.items ?? []);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [extra, setExtra] = useState('');
  const [kind, setKind] = useState<'none' | Reminder['kind']>(list?.reminder?.kind ?? 'none');
  const [days, setDays] = useState<number[]>(list?.reminder?.kind === 'weekly' ? list.reminder.days : []);
  // One moment for both kinds. Weekly only looks at the time.
  const [moment, setMoment] = useState(() => {
    const r = list?.reminder;
    if (!r) return tomorrowEvening();
    if (r.kind === 'once') return onceDate(r);
    const d = tomorrowEvening();
    d.setHours(r.hour, r.minute);
    return d;
  });
  const [message, setMessage] = useState<string | null>(null);

  const change = (itemId: string, next: Partial<ListItem>) =>
    setItems((all) => all.map((i) => (i.id === itemId ? { ...i, ...next } : i)));
  const removeItem = (itemId: string) => setItems((all) => all.filter((i) => i.id !== itemId));
  const toggleCard = (cardId: string) => {
    feel.tick();
    setItems((all) =>
      all.some((i) => i.cardId === cardId)
        ? all.filter((i) => i.cardId !== cardId)
        : [...all, { ...noPlace, id: newId(), cardId, text: '', checked: false }],
    );
  };
  const withExtra = (): ListItem[] =>
    extra.trim() ? [...items, { ...noPlace, id: newId(), cardId: null, text: extra.trim(), checked: false }] : items;
  const addExtra = () => {
    setItems(withExtra());
    setExtra('');
  };

  const reminder = (): Reminder | null => {
    const time = { hour: moment.getHours(), minute: moment.getMinutes() };
    if (kind === 'weekly') return { kind, days: [...days].sort(), ...time };
    if (kind === 'once') return { kind, date: toDay(moment), ...time };
    return null;
  };

  const save = async () => {
    const r = reminder();
    if (!name.trim()) return setMessage(t.needListName);
    if (r?.kind === 'weekly' && r.days.length === 0) return setMessage(t.needDay);
    // An old reminder that was left alone may stay, it just does nothing any more.
    const before = list?.reminder;
    const changed = JSON.stringify(r) !== JSON.stringify(before ?? null);
    if (r && changed && isPast(r, new Date())) return setMessage(t.needFuture);
    // Words typed but not yet added are clearly meant to be on the list.
    const input = { name: name.trim(), items: withExtra().filter((i) => i.cardId || i.text.trim()), reminder: r };
    try {
      if (list) updateList(list.id, input);
      else addList(input);
    } catch {
      return setMessage(t.saveFailed);
    }
    feel.tick();
    router.back();
    if (!r || !changed) return;
    // Only now is it clear that notifications are wanted.
    if (await askToNotify()) syncReminders();
    else Alert.alert(t.reminder, t.notificationsOff, [{ text: t.cancel, style: 'cancel' }, { text: t.turnOn, onPress: openPhoneSettings }]);
  };

  const remove = () =>
    Alert.alert(t.deleteTitle(list!.name), t.deleteBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          router.dismissTo('/lists');
          deleteList(list!.id);
        },
      },
    ]);

  const { favourites, others } = splitCards(cards);
  const small = Math.floor((width - 40 - 20) / 3);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        {...scrollFeel}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      >
        <Txt variant="display" accessibilityRole="header">{list ? t.editList : t.newList}</Txt>

        <Field
          label={t.name}
          value={name}
          onChangeText={(v) => { setName(v); setMessage(null); }}
          placeholder={t.listNamePlaceholder}
          returnKeyType="done"
        />

        {items.length > 0 ? (
          <Labelled label={t.onTheList}>
            {items.map((item) => {
              const { name: label, place } = describeItem(item, cards, t);
              const own = item.cardId === null;
              const open = openItem === item.id;
              return (
                <View key={item.id} style={[styles.item, { backgroundColor: theme.field, borderColor: theme.line }]}>
                  <View style={styles.itemTop}>
                    <Pressable
                      accessibilityRole={own ? 'button' : 'text'}
                      accessibilityLabel={own ? t.changeItem(label) : undefined}
                      disabled={!own}
                      onPress={() => setOpenItem(open ? null : item.id)}
                      style={{ flex: 1, paddingVertical: 10 }}
                    >
                      <Txt variant="strong">{label}</Txt>
                      {place ? <Txt variant="small" muted>{place}</Txt> : own && !open ? <Txt variant="small" muted>{t.whereKept}</Txt> : null}
                    </Pressable>
                    {own ? (
                      <Pressable accessible={false} hitSlop={6} onPress={() => setOpenItem(open ? null : item.id)} style={styles.tool}>
                        <Icon name="pencil" color={theme.muted} size={20} />
                      </Pressable>
                    ) : null}
                    <Pressable accessibilityRole="button" accessibilityLabel={t.removeItem(label)} hitSlop={6} onPress={() => removeItem(item.id)} style={styles.tool}>
                      <Icon name="close" color={theme.text} size={20} />
                    </Pressable>
                  </View>
                  {open ? (
                    <View style={{ gap: 14, paddingBottom: 14 }}>
                      <Field label={t.description} value={item.text} onChangeText={(text) => change(item.id, { text })} returnKeyType="done" />
                      <PlaceField value={item} onChange={(place) => change(item.id, { home: place.home, homeText: place.homeText })} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Labelled>
        ) : null}

        <View style={styles.extra}>
          <View style={{ flex: 1 }}>
            <Field
              label={t.somethingElse}
              placeholder={t.somethingElsePlaceholder}
              value={extra}
              onChangeText={setExtra}
              onSubmitEditing={addExtra}
              submitBehavior="submit"
              returnKeyType="done"
            />
          </View>
          <Button icon="plus" label={t.addItem} disabled={!extra.trim()} onPress={addExtra} />
        </View>

        {cards.length > 0 ? (
          <Labelled label={t.cardsToAdd}>
            <Txt variant="small" muted>{t.cardsToAddBody}</Txt>
            <View style={styles.grid}>
              {[...favourites, ...others].map((card) => {
                const on = items.some((i) => i.cardId === card.id);
                const label = card.name || t.unnamed;
                return (
                  <Pressable
                    key={card.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={label}
                    onPress={() => toggleCard(card.id)}
                    style={{ width: small, gap: 4 }}
                  >
                    <View style={[styles.pick, { height: small * CARD_RATIO, borderColor: on ? theme.text : theme.cardEdge, borderWidth: on ? 3 : StyleSheet.hairlineWidth }]}>
                      <CardFace card={card} />
                      {on ? <View style={[styles.on, { backgroundColor: theme.text }]}><Icon name="check" color={theme.background} size={16} /></View> : null}
                    </View>
                    <Txt variant="small" numberOfLines={1}>{label}</Txt>
                  </Pressable>
                );
              })}
            </View>
          </Labelled>
        ) : null}

        <Labelled label={t.reminder}>
          <View style={styles.wrap}>
            {(['none', 'weekly', 'once'] as const).map((k) => (
              <Button
                key={k}
                label={t.reminderKinds[k]}
                kind={kind === k ? 'primary' : 'plain'}
                selected={kind === k}
                onPress={() => { feel.tick(); setKind(k); setMessage(null); }}
              />
            ))}
          </View>
        </Labelled>
        {kind === 'weekly' ? (
          <Labelled label={t.days}>
            <View style={styles.week}>
              {DAYS.map((day) => {
                const on = days.includes(day);
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={t.weekdayNames[day - 1]}
                    onPress={() => { feel.tick(); setMessage(null); setDays(on ? days.filter((d) => d !== day) : [...days, day]); }}
                    style={[styles.day, { backgroundColor: on ? theme.action : theme.field, borderColor: on ? theme.action : theme.line }]}
                  >
                    <Txt variant="small" maxFontSizeMultiplier={1.2} style={{ color: on ? theme.onAction : theme.text }}>{t.weekdays[day - 1]}</Txt>
                  </Pressable>
                );
              })}
            </View>
          </Labelled>
        ) : null}
        {kind !== 'none' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
            {kind === 'once' ? (
              <Labelled label={t.date}>
                <DateField mode="date" label={t.date} value={moment} onChange={(d) => { setMoment(d); setMessage(null); }} />
              </Labelled>
            ) : null}
            <Labelled label={t.time}>
              <DateField mode="time" label={t.time} value={moment} onChange={(d) => { setMoment(d); setMessage(null); }} />
            </Labelled>
          </View>
        ) : null}

        {list ? <Button kind="danger" label={t.deleteList} onPress={remove} style={{ marginTop: 12 }} /> : null}
      </ScrollView>

      {message ? <Txt accessibilityLiveRegion="assertive" style={[styles.message, { color: theme.danger }]}>{message}</Txt> : null}
      <BottomBar>
        <Button label={t.cancel} onPress={() => router.back()} />
        <Button kind="primary" label={t.save} onPress={save} style={{ flex: 1 }} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14 },
  itemTop: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 6 },
  tool: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  extra: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pick: { borderRadius: 7, overflow: 'hidden' },
  on: { position: 'absolute', right: 0, top: 0, width: 26, height: 24, borderBottomLeftRadius: 7, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  message: { paddingHorizontal: 20, paddingVertical: 10 },
});
