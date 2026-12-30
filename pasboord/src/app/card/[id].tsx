import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeView } from '@/barcode/BarcodeView';
import { readable } from '@/barcode/readable';
import { sampleCards } from '@/cards/sample';
import { FLAG_SMALL, FLAG_X, HALYARD_X } from '@/components/hoist';
import { Txt } from '@/components/Txt';
import { Flag } from '@/flags/Flag';
import { FLAG_HEIGHT, flags } from '@/flags/flags';
import { useBrightScreen } from '@/hooks/useBrightScreen';
import { useStrings } from '@/i18n';
import { barcodeColors, useTheme } from '@/theme/colors';

const HOIST_MS = 280;

export default function OpenCard() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const card = sampleCards.find((c) => c.id === id);
  // Number pennants are longer than letter flags, so the width can be the limit too.
  const shape = card ? flags[card.flag].width / FLAG_HEIGHT : 1;
  useBrightScreen(useIsFocused());

  const flagHeight = Math.round(Math.min(200, height * 0.23, (width - FLAG_X - 20) / shape));
  const flagTop = insets.top + 12;

  // The flag starts at the size and place it had on the home screen, and is hoisted from there.
  const hoisted = useSharedValue(still ? 1 : 0);
  const start = Math.max(Number(from) || 0, flagTop + 120) - flagTop;
  useEffect(() => {
    if (!still) hoisted.value = withTiming(1, { duration: HOIST_MS, easing: Easing.out(Easing.cubic) });
  }, [hoisted, still]);
  const flagStyle = useAnimatedStyle(() => {
    const down = 1 - hoisted.value;
    return {
      transform: [{ translateY: start * down }, { scale: 1 - (1 - FLAG_SMALL / flagHeight) * down }],
    };
  });

  if (!card) return null;
  const { barcode } = card;
  const digits = barcode && readable(barcode);
  const square = barcode?.type === 'qr' || barcode?.type === 'aztec';

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: flagTop, paddingBottom: 24 }}>
        <View style={{ height: flagHeight }} />
        <Txt variant="display" accessibilityRole="header" style={styles.name}>{card.name}</Txt>

        {barcode && digits ? (
          <View style={styles.paper}>
            <BarcodeView
              barcode={barcode}
              maxWidth={width - 8}
              maxHeight={square ? Math.min(width * 0.7, 270) : 130}
              label={t.barcodeOf(card.name, digits)}
            />
            <Txt selectable maxFontSizeMultiplier={1.8} style={styles.digits}>{digits}</Txt>
          </View>
        ) : null}

        <View style={styles.below}>
          {card.note ? <Txt>{card.note}</Txt> : null}
          <Txt variant="small" muted>{t.applePayTip}</Txt>
        </View>
      </ScrollView>

      {/* Drawn over the barcode, so the flag passes in front of it on its way up. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.halyard, { height: flagTop + flagHeight, backgroundColor: theme.halyard }]} />
        <Animated.View style={[styles.flag, { top: flagTop }, flagStyle]}>
          <Flag id={card.flag} height={flagHeight} />
        </Animated.View>
      </View>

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
  halyard: { position: 'absolute', left: HALYARD_X, top: 0, width: 2 },
  flag: { position: 'absolute', left: FLAG_X, transformOrigin: 'top left' },
  name: { paddingHorizontal: HALYARD_X, paddingTop: 14, paddingBottom: 16 },
  paper: { backgroundColor: barcodeColors.paper, alignItems: 'center', paddingTop: 22, paddingBottom: 16 },
  digits: { color: barcodeColors.ink, fontSize: 22, lineHeight: 30, letterSpacing: 1, paddingTop: 10, paddingHorizontal: 20, textAlign: 'center' },
  below: { paddingHorizontal: HALYARD_X, paddingTop: 20, gap: 12 },
  bar: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  close: { minHeight: 54, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
