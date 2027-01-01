import { CameraView } from 'expo-camera';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useStrings } from '@/i18n';
import { photos } from '@/photos/photos';
import { useTheme } from '@/theme/colors';

import { Button } from './Button';
import { CardPhoto } from './CardPhoto';
import { CARD_RATIO } from './CardTile';
import { Labelled } from './Field';
import { Icon } from './Icon';
import { Txt } from './Txt';

interface Props {
  front: string | null;
  back: string | null;
  onFront: (name: string | null) => void;
  onBack: (name: string | null) => void;
}

/**
 * The iPhone's own document scanner finds the edges of the card, straightens it and cuts it out.
 * One scan can hold both sides. Empty when the user cancels.
 */
async function photograph(): Promise<string[]> {
  try {
    return (await CameraView.scanDocumentAsync({ quality: 0.9 }))?.pages ?? [];
  } catch {
    // No scanner on this device: an ordinary photo will do.
    const shot = await launchCameraAsync({ mediaTypes: ['images'] });
    return shot.canceled ? [] : [shot.assets[0].uri];
  }
}

export function PhotoFields({ front, back, onFront, onBack }: Props) {
  const theme = useTheme();
  const t = useStrings();
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const wide = width - 40;

  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch {
      Alert.alert(t.photoFailed);
    } finally {
      setBusy(false);
    }
  };

  const take = (side: 'front' | 'back') =>
    work(async () => {
      if (!(await requestCameraPermissionsAsync()).granted) return Alert.alert(t.photoCameraOff);
      const [first, second] = await photograph();
      if (!first) return;
      (side === 'front' ? onFront : onBack)(await photos.save(first));
      if (side === 'front' && second) onBack(await photos.save(second));
    });

  const choose = (set: Props['onFront']) =>
    work(async () => {
      const picked = await launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!picked.canceled) set(await photos.save(picked.assets[0].uri));
    });

  const shown = (name: string, label: string, set: Props['onFront']) => (
    <View style={{ gap: 10 }}>
      <CardPhoto key={name} name={name} label={label} width={wide} maxHeight={280} />
      <View style={styles.row}>
        <Button label={t.turnPhoto} disabled={busy} onPress={() => work(async () => set(await photos.turn(name)))} style={{ flex: 1 }} />
        <Button label={t.removePhoto} disabled={busy} onPress={() => set(null)} style={{ flex: 1 }} />
      </View>
    </View>
  );

  return (
    <Labelled label={t.photo}>
      {front ? (
        shown(front, t.front, onFront)
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => take('front')}
            style={({ pressed }) => [
              styles.empty,
              { minHeight: wide * CARD_RATIO * 0.8, borderColor: theme.muted, backgroundColor: theme.field, opacity: pressed || busy ? 0.6 : 1 },
            ]}
          >
            <Icon name="photo" color={theme.text} size={32} />
            <Txt variant="strong" style={{ textAlign: 'center' }}>{t.takePhoto}</Txt>
            <Txt variant="small" muted style={{ textAlign: 'center' }}>{t.photoHint}</Txt>
          </Pressable>
          <Button label={t.choosePhoto} disabled={busy} onPress={() => choose(onFront)} />
        </>
      )}
      {back ? (
        shown(back, t.back, onBack)
      ) : front ? (
        <View style={styles.row}>
          <Button label={t.takeBack} disabled={busy} onPress={() => take('back')} style={{ flex: 1 }} />
          <Button icon="photo" label={`${t.back}: ${t.choosePhoto}`} disabled={busy} onPress={() => choose(onBack)} />
        </View>
      ) : null}
      <Txt variant="small" muted>{t.photoWarning}</Txt>
    </Labelled>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 16 },
});
