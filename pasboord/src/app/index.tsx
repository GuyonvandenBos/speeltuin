import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchCards, splitCards } from '@/cards/order';
import type { Card } from '@/cards/types';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { CardTile } from '@/components/CardTile';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import appName from '@/config/app-name.json';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { useCards } from '@/store/store';
import { useTheme } from '@/theme/colors';
import { fonts } from '@/theme/type';

const open = (card: Card, from: { x: number; y: number; width: number }) =>
  router.push({ pathname: '/card/[id]', params: { id: card.id, ...from } });

const GAP = 12;

export default function Home() {
  const theme = useTheme();
  const t = useStrings();
  const cards = useCards();
  const insets = useSafeAreaInsets();
  const scrollFeel = useScrollFeel();
  const { width, fontScale } = useWindowDimensions();
  const [query, setQuery] = useState('');

  // Two cards side by side. With large text one per row, so names stay readable.
  const columns = fontScale > 1.35 ? 1 : 2;
  const cardWidth = Math.floor((width - 16 * 2 - GAP * (columns - 1)) / columns);

  const found = searchCards(cards, query);
  const { favourites, others } = splitCards(found);

  const grid = (list: Card[]) => (
    <View style={styles.grid}>
      {list.map((card) => <CardTile key={card.id} card={card} width={cardWidth} onOpen={open} />)}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        {...scrollFeel}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Txt variant="display" accessibilityRole="header" style={styles.heading}>{appName.name}</Txt>

        {favourites.length > 0 && (
          <>
            <View style={styles.section}>
              <Txt variant="small" muted accessibilityRole="header">{t.favourites}</Txt>
              {favourites.length > 1 && !query ? (
                <Pressable accessibilityRole="button" hitSlop={14} onPress={() => router.push('/order')}>
                  <Txt variant="small" style={styles.link}>{t.order}</Txt>
                </Pressable>
              ) : null}
            </View>
            {grid(favourites)}
          </>
        )}
        {others.length > 0 && (
          <>
            <View style={styles.section}>
              <Txt variant="small" muted accessibilityRole="header">{t.mostUsed}</Txt>
            </View>
            {grid(others)}
          </>
        )}

        {cards.length === 0 ? (
          <View style={styles.empty}>
            <Txt variant="title">{t.emptyTitle}</Txt>
            <Txt muted>{t.emptyBody}</Txt>
          </View>
        ) : found.length === 0 ? (
          <Txt muted style={styles.empty}>{t.noResults(query.trim())}</Txt>
        ) : null}
      </ScrollView>

      <BottomBar>
        <Button icon="sliders" label={t.settings} onPress={() => router.push('/settings')} />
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
        <Button kind="primary" icon="plus" label={t.add} onPress={() => router.push('/add')} style={styles.add} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: 20, paddingBottom: 6 },
  section: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  link: { fontFamily: fonts.bodyStrong },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: 16 },
  empty: { paddingHorizontal: 20, paddingTop: 28, gap: 6 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 14, borderWidth: 1, borderRadius: 6 },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 17, paddingVertical: 12 },
  add: { width: 72 },
});
