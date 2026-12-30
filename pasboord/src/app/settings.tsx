import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackupError, unpackBackup } from '@/backup/backup';
import { pickBackup, shareBackup } from '@/backup/files';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { Labelled } from '@/components/Field';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { changeSettings, restoreCards, useCards, useSettings } from '@/store/store';
import { useTheme } from '@/theme/colors';

export default function SettingsScreen() {
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const cards = useCards();
  const scrollFeel = useScrollFeel();
  const [busy, setBusy] = useState(false);

  const makeBackup = async () => {
    setBusy(true);
    try {
      await shareBackup(cards);
    } catch {
      Alert.alert(t.exportFailed);
    } finally {
      setBusy(false);
    }
  };

  const failed = (e: unknown) =>
    Alert.alert(t.importFailed, e instanceof BackupError ? t.importProblems[e.problem] : t.saveFailed);

  const restore = async () => {
    try {
      const bytes = await pickBackup();
      if (!bytes) return;
      const backup = unpackBackup(bytes);
      const put = (mode: 'add' | 'replace') => () => {
        try {
          const { added, skipped } = restoreCards(backup.cards, backup.photos, mode);
          feel.success();
          Alert.alert(t.importDone, t.importResult(added, skipped));
        } catch (e) {
          failed(e);
        }
      };
      if (cards.length === 0) return put('add')();
      Alert.alert(t.importTitle(backup.cards.length), t.importBody, [
        { text: t.importAdd, onPress: put('add') },
        { text: t.importReplace, style: 'destructive', onPress: put('replace') },
        { text: t.cancel, style: 'cancel' },
      ]);
    } catch (e) {
      failed(e);
    }
  };

  const toggle = (label: string, key: 'applePayTip' | 'haptics') => (
    <View style={styles.toggle}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Switch
        accessibilityLabel={label}
        value={settings[key]}
        onValueChange={(on) => { changeSettings({ [key]: on }); feel.tick(); }}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView {...scrollFeel} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <Txt variant="display" accessibilityRole="header">{t.settings}</Txt>

        <Labelled label={t.language}>
          <View style={styles.wrap}>
            {(['auto', 'nl', 'en'] as const).map((language) => (
              <Button
                key={language}
                label={t.languages[language]}
                kind={settings.language === language ? 'primary' : 'plain'}
                selected={settings.language === language}
                onPress={() => { changeSettings({ language }); feel.tick(); }}
              />
            ))}
          </View>
        </Labelled>

        <View style={{ gap: 12 }}>
          {toggle(t.tipSetting, 'applePayTip')}
          {toggle(t.hapticsSetting, 'haptics')}
          <Txt variant="small" muted>{t.hapticsNote}</Txt>
        </View>

        <Labelled label={t.backup}>
          <Txt>{t.backupBody}</Txt>
          <Button
            label={t.export}
            disabled={busy || cards.length === 0}
            onPress={() =>
              Alert.alert(t.exportTitle, t.exportBody, [
                { text: t.cancel, style: 'cancel' },
                { text: t.continue, onPress: makeBackup },
              ])
            }
          />
          <Button label={t.import} disabled={busy} onPress={restore} />
        </Labelled>

        <Txt variant="small" muted>{t.privacy}</Txt>
      </ScrollView>
      <BottomBar>
        <Button kind="primary" label={t.done} onPress={() => router.back()} style={{ flex: 1 }} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 28 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 },
});
