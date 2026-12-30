import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { useStrings } from '@/i18n';
import { photos } from '@/photos/photos';

import { Button } from './Button';
import { CardPhoto } from './CardPhoto';
import { Txt } from './Txt';

interface Props { label: string; value: string | null; onChange: (name: string | null) => void }

export function PhotoField({ label, value, onChange }: Props) {
  const t = useStrings();
  const [busy, setBusy] = useState(false);

  const pick = async (camera: boolean) => {
    if (camera && !(await requestCameraPermissionsAsync()).granted) return Alert.alert(t.photoCameraOff);
    setBusy(true);
    try {
      const picked = await (camera ? launchCameraAsync : launchImageLibraryAsync)({ mediaTypes: ['images'] });
      if (!picked.canceled) {
        const { uri, width, height } = picked.assets[0];
        onChange(await photos.save(uri, width, height));
      }
    } catch {
      Alert.alert(t.photoFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Txt variant="strong">{label}</Txt>
      {value ? (
        <>
          <CardPhoto name={value} label={label} />
          <Button label={t.removePhoto} onPress={() => onChange(null)} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t.takePhoto} disabled={busy} onPress={() => pick(true)} style={{ flex: 1 }} />
          <Button label={t.choosePhoto} disabled={busy} onPress={() => pick(false)} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}
