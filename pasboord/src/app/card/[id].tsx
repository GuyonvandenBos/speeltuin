import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeView } from '@/barcode/BarcodeView';
import { readable } from '@/barcode/readable';
import { splitCards } from '@/cards/order';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { CardPhoto } from '@/components/CardPhoto';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useBrightScreen } from '@/hooks/useBrightScreen';
import { useStrings } from '@/i18n';
import { changeSettings, countUse, getState, updateCard, useCards, useSettings } from '@/store/store';
import { barcodeColors, cardColors, useTheme } from '@/theme/colors';

const OPEN_MS = 260;
const SWIPE_MS = 180;

export default function OpenCard() {
  const from = useLocalSearchParams<{ id: string; x?: string; y?: string; width?: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const scrollFeel = useScrollFeel();
  const { applePayTip } = useSettings();
  const cards = useCards();
  const [id, setId] = useState(from.id);
  // Swiping follows the order of the home screen, as it was when this card was opened.
  const [row] = useState(() => {
    const { favourites, others } = splitCards(getState().cards);
    return [...favourites, ...others].map((c) => c.id);
  });
  const card = cards.find((c) => c.id === id);
  useBrightScreen(useIsFocused());
  useEffect(() => countUse(from.id), [from.id]);

  // The card starts at the size and place it had on the home screen, and grows from there to the
  // top. The barcode never waits for it.
  const opened = useSharedValue(still ? 1 : 0);
  const [x, y, size] = [Number(from.x) || 0, Number(from.y) || 120, (Number(from.width) || width) / width];
  useEffect(() => {
    if (!still) opened.value = withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) });
  }, [opened, still]);
  const grow = useAnimatedStyle(() => {
    const left = 1 - opened.value;
    return {
      transform: [{ translateX: x * left }, { translateY: y * left }, { scale: 1 - (1 - size) * left }],
    };
  });

  const shift = useSharedValue(0);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));
  const neighbour = (step: 1 | -1): string | undefined => row[row.indexOf(id) + step];
  const go = (step: 1 | -1) => {
    const next = neighbour(step);
    if (next) {
      feel.tick();
      setId(next);
      shift.value = still ? 0 : step * width * 0.6;
    } else {
      feel.bump();
    }
    shift.value = withTiming(0, { duration: SWIPE_MS });
  };
  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-15, 15],
    failOffsetY: [-15, 15],
    onUpdate: (e) => {
      // At either end of the row the card gives a little and springs back.
      const free = neighbour(e.translationX < 0 ? 1 : -1);
      shift.value = e.translationX * (free ? 1 : 0.25);
    },
    onDeactivate: (e) => {
      if (Math.abs(e.translationX) > 70 || Math.abs(e.velocityX) > 700) go(e.translationX < 0 ? 1 : -1);
      else shift.value = withTiming(0, { duration: SWIPE_MS });
    },
  });

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!card) return null;
  const { barcode, front, back } = card;
  const { fill, fade, ink } = cardColors[card.color];
  const digits = barcode && readable(barcode);
  const square = barcode?.type === 'qr' || barcode?.type === 'aztec';

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={ink === cardColors.white.ink ? 'dark' : 'light'} />
      <GestureDetector gesture={swipe}>
        <Animated.View
          style={[{ flex: 1 }, slide]}
          accessibilityActions={[
            { name: 'increment', label: t.nextCard },
            { name: 'decrement', label: t.previousCard },
          ]}
          onAccessibilityAction={({ nativeEvent }) => go(nativeEvent.actionName === 'increment' ? 1 : -1)}
        >
          <ScrollView {...scrollFeel} alwaysBounceHorizontal={false} contentContainerStyle={{ paddingBottom: 24 }}>
            <Animated.View style={[styles.header, { paddingTop: insets.top + 56 }, grow]}>
              <LinearGradient colors={[fill, fade]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Txt variant="display" accessibilityRole="header" style={{ color: ink }}>{card.name}</Txt>
              {card.note ? <Txt style={{ color: ink }}>{card.note}</Txt> : null}
            </Animated.View>

            {barcode && digits ? (
              <View style={styles.paper}>
                <BarcodeView
                  barcode={barcode}
                  maxWidth={width - 8}
                  maxHeight={square ? Math.min(width * 0.76, 300) : 160}
                  label={t.barcodeOf(card.name, digits)}
                />
                <Txt selectable numberOfLines={3} maxFontSizeMultiplier={1.8} style={styles.digits}>{digits}</Txt>
              </View>
            ) : null}

            {front || back ? (
              <View style={styles.photos}>
                {front ? <CardPhoto key={front} name={front} label={`${card.name}, ${t.front}`} /> : null}
                {back ? <CardPhoto key={back} name={back} label={`${card.name}, ${t.back}`} /> : null}
              </View>
            ) : null}

            {barcode && applePayTip ? (
              <View style={styles.tip}>
                {/* Without a bottom inset this iPhone has a Home button, and Apple Pay works differently. */}
                <Txt variant="small" muted style={{ flex: 1 }}>{insets.bottom > 0 ? t.applePayTip : t.applePayTipHome}</Txt>
                <Button icon="close" label={t.hideTip} onPress={() => changeSettings({ applePayTip: false })} style={styles.hide} />
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>
      </GestureDetector>

      <BottomBar>
        <Button
          icon="star"
          filled={card.favourite}
          selected={card.favourite}
          label={card.favourite ? t.removeFavourite : t.makeFavourite}
          onPress={() => {
            feel.tick();
            updateCard(card.id, { favourite: !card.favourite });
          }}
        />
        <Button icon="pencil" label={t.edit} onPress={() => router.push({ pathname: '/edit', params: { id: card.id } })} />
        <Button kind="primary" label={t.close} onPress={close} style={{ flex: 1 }} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the barcode, so the card passes in front of it on its way up.
  header: { zIndex: 1, transformOrigin: 'top left', paddingHorizontal: 20, paddingBottom: 18, gap: 4 },
  paper: { backgroundColor: barcodeColors.paper, alignItems: 'center', paddingTop: 32, paddingBottom: 22 },
  digits: { color: barcodeColors.ink, fontSize: 22, lineHeight: 30, letterSpacing: 1, paddingTop: 12, paddingHorizontal: 20, textAlign: 'center' },
  photos: { padding: 16, gap: 12 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 18 },
  hide: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, borderWidth: 0, backgroundColor: 'transparent' },
});
