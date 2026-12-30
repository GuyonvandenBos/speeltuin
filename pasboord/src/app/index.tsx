import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchCards, splitCards } from '@/cards/order';
import { sampleCards } from '@/cards/sample';
import type { Card } from '@/cards/types';
import { CardTile } from '@/components/CardTile';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import appName from '@/config/app-name.json';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/colors';
import { fonts } from '@/theme/type';

const open = (card: Card, from: { x: number; y: number; width: number }) =>
  router.push({ pathname: '/card/[id]', params: { id: card.id, ...from } });

const GAP = 12;

export default function Home() {
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [query, setQuery] = useState('');

  // Two cards side by side. With large text one per row, so names stay readable.
  const columns = fontScale > 1.35 ? 1 : 2;
  const cardWidth = Math.floor((width - 16 * 2 - GAP * (columns - 1)) / columns);

  const found = searchCards(sampleCards, query);
  const { favourites, others } = splitCards(found);

  const section = (title: string, cards: Card[]) =>
    cards.length > 0 && (
      <View>
        <Txt variant="small" muted accessibilityRole="header" style={styles.section}>{title}</Txt>
        <View style={styles.grid}>
          {cards.map((card) => <CardTile key={card.id} card={card} width={cardWidth} onOpen={open} />)}
        </View>
      </View>
    );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Txt variant="display" accessibilityRole="header" style={styles.heading}>{appName.name}</Txt>
        {found.length > 0 ? (
          <View>
            {section(t.favourites, favourites)}
            {section(t.mostUsed, others)}
          </View>
        ) : (
          <Txt muted style={styles.empty}>{t.noResults(query.trim())}</Txt>
        )}
      </ScrollView>

      <View style={[styles.bar, { borderColor: theme.line, backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={[styles.search, { backgroundColor: theme.field, borderColor: theme.line }]}>
          <Icon name="search" color={theme.muted} size={20} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t.search}
            placeholderTextColor={theme.muted}
            accessibilityLabel={t.search}
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, { color: theme.text }]}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.clearSearch} hitSlop={12} onPress={() => setQuery('')}>
              <Icon name="close" color={theme.muted} size={18} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.add}
          onPress={() => Alert.alert(t.notYet, t.notYetBody)}
          style={({ pressed }) => [styles.add, { backgroundColor: theme.action, opacity: pressed ? 0.7 : 1 }]}
        >
          <Icon name="plus" color={theme.onAction} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: 20, paddingBottom: 6 },
  section: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: 16 },
  empty: { paddingHorizontal: 20, paddingTop: 24 },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 16, borderWidth: 1, borderRadius: 6 },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 17, paddingVertical: 12 },
  add: { width: 72, minHeight: 54, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
