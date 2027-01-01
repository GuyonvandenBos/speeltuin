import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType as CameraType } from 'expo-camera';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { barcodeLabels } from '@/barcode/labels';
import { PhotoReader, type PhotoReaderHandle } from '@/barcode/PhotoReader';
import { fromScan, needsSecondLook, type ScanResult } from '@/barcode/scan';
import { setDraft, type Draft } from '@/cards/draft';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { useStrings } from '@/i18n';

const types: CameraType[] = [
  'qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'itf14', 'pdf417', 'aztec', 'codabar',
];

const night = '#0B1D33';
const light = '#F7F8F7';

export default function Add() {
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [permission, request] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [reading, setReading] = useState(false);
  const reader = useRef<PhotoReaderHandle>(null);
  const seen = useRef('');
  const finished = useRef(false);

  // The user just tapped "add card", so this is the moment to ask.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) request();
  }, [permission, request]);

  const next = (draft: Draft) => {
    if (finished.current) return;
    finished.current = true;
    setDraft(draft);
    router.replace('/edit');
  };
  const use = ({ barcode, assumedLetters }: ScanResult) => next({ kind: 'scanned', barcode, assumedLetters });

  const onScan = ({ type, data }: BarcodeScanningResult) => {
    if (reading) return;
    const result = fromScan(type, data);
    if (!result) return;
    const key = `${result.barcode.type} ${result.barcode.data}`;
    if (needsSecondLook(result.barcode.type) && seen.current !== key) {
      seen.current = key;
      return;
    }
    use(result);
  };

  const pickPhoto = async () => {
    const picked = await launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (picked.canceled) return;
    setReading(true);
    const found = await reader.current!.read(picked.assets[0]);
    setReading(false);
    if (found.length === 1) return use(found[0]);
    if (found.length === 0) {
      return Alert.alert(t.nothingFoundTitle, t.nothingFoundBody, [
        { text: t.typeIt, onPress: () => next({ kind: 'typed' }) },
        { text: t.cancel, style: 'cancel' },
      ]);
    }
    Alert.alert(t.whichTitle, t.whichBody, [
      ...found.map((f) => ({ text: `${barcodeLabels[f.barcode.type]}: ${f.barcode.data.slice(0, 30)}`, onPress: () => use(f) })),
      { text: t.cancel, style: 'cancel' as const },
    ]);
  };

  const ways: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: 'photo', label: t.fromPhoto, onPress: pickPhoto },
    { icon: 'keyboard', label: t.byHand, onPress: () => next({ kind: 'typed' }) },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: night }}>
      <StatusBar style="light" />
      {permission?.granted && focused ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{ barcodeTypes: types }}
          onBarcodeScanned={onScan}
          enableTorch={torch}
        />
      ) : null}
      <PhotoReader ref={reader} />

      <View style={[styles.middle, { paddingTop: insets.top }]} pointerEvents="box-none">
        {permission && !permission.granted && !permission.canAskAgain ? (
          <View style={styles.off}>
            <Txt variant="title" style={styles.light}>{t.cameraOffTitle}</Txt>
            <Txt style={styles.light}>{t.cameraOffBody}</Txt>
            <Button label={t.openSettings} onPress={() => Linking.openSettings()} style={{ marginTop: 10 }} />
          </View>
        ) : (
          <>
            <View style={styles.frame} />
            <View style={styles.hint} accessibilityLiveRegion="polite">
              {reading ? <ActivityIndicator color={light} /> : null}
              <Txt variant="strong" style={styles.light}>{reading ? t.scanning : t.aim}</Txt>
            </View>
          </>
        )}
      </View>

      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button label={t.noBarcode} disabled={reading} onPress={() => next({ kind: 'photos' })} />
        <View style={styles.ways}>
          {ways.map(({ icon, label, onPress }) => (
            <Pressable
              key={icon}
              accessibilityRole="button"
              disabled={reading}
              onPress={onPress}
              style={({ pressed }) => [styles.way, { opacity: pressed || reading ? 0.6 : 1 }]}
            >
              <Icon name={icon} color={light} />
              <Txt variant="small" maxFontSizeMultiplier={1.6} style={[styles.light, { textAlign: 'center' }]}>{label}</Txt>
            </Pressable>
          ))}
        </View>
        <View style={styles.actions}>
          <Button
            icon="torch"
            label={t.torch}
            filled={torch}
            selected={torch}
            disabled={!permission?.granted}
            onPress={() => setTorch(!torch)}
          />
          <Button label={t.cancel} onPress={() => router.back()} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  light: { color: light },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  frame: { width: '82%', aspectRatio: 1.45, borderWidth: 3, borderColor: '#FFC900', borderRadius: 10 },
  hint: { flexDirection: 'row', gap: 10, backgroundColor: night, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6 },
  off: { paddingHorizontal: 28, gap: 8 },
  panel: { backgroundColor: night, paddingTop: 14, paddingHorizontal: 16, gap: 14 },
  ways: { flexDirection: 'row' },
  way: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
});
