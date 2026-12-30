import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeView } from '@/barcode/BarcodeView';
import { readable } from '@/barcode/readable';
import { sampleCards } from '@/cards/sample';
import { Txt } from '@/components/Txt';
import { useBrightScreen } from '@/hooks/useBrightScreen';
import { useStrings } from '@/i18n';
import { barcodeColors, cardColors, useTheme } from '@/theme/colors';

const OPEN_MS = 260;

export default function OpenCard() {
  const from = useLocalSearchParams<{ id: string; x?: string; y?: string; width?: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const card = sampleCards.find((c) => c.id === from.id);
  useBrightScreen(useIsFocused());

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

  if (!card) return null;
  const { barcode } = card;
  const { fill, fade, ink } = cardColors[card.color];
  const digits = barcode && readable(barcode);
  const square = barcode?.type === 'qr' || barcode?.type === 'aztec';

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={ink === cardColors.white.ink ? 'dark' : 'light'} />
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Animated.View style={[styles.header, { paddingTop: insets.top + 64 }, grow]}>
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
            <Txt selectable maxFontSizeMultiplier={1.8} style={styles.digits}>{digits}</Txt>
          </View>
        ) : null}

        <Txt variant="small" muted style={styles.tip}>{t.applePayTip}</Txt>
      </ScrollView>

      <View style={[styles.bar, { borderColor: theme.line, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={({ pressed }) => [styles.close, { backgroundColor: theme.action, opacity: pressed ? 0.7 : 1 }]}
        >
          <Txt variant="strong" style={{ color: theme.onAction }}>{t.close}</Txt>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the barcode, so the card passes in front of it on its way up.
  header: { zIndex: 1, transformOrigin: 'top left', paddingHorizontal: 20, paddingBottom: 18, gap: 4 },
  paper: { backgroundColor: barcodeColors.paper, alignItems: 'center', paddingTop: 32, paddingBottom: 22 },
  digits: { color: barcodeColors.ink, fontSize: 22, lineHeight: 30, letterSpacing: 1, paddingTop: 12, paddingHorizontal: 20, textAlign: 'center' },
  tip: { paddingHorizontal: 20, paddingTop: 20 },
  bar: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  close: { minHeight: 54, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
