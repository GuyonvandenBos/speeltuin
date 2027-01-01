import { StyleSheet, View } from 'react-native';

import { homes, type Place } from '@/cards/place';
import { feel } from '@/feel/haptics';
import { useStrings } from '@/i18n';

import { Button } from './Button';
import { Field, Labelled } from './Field';

export function PlaceField({ value, onChange }: { value: Place; onChange: (place: Place) => void }) {
  const t = useStrings();
  return (
    <>
      <Labelled label={t.whereKept} hint={t.optional}>
        <View style={styles.wrap}>
          {homes.map((home) => (
            <Button
              key={home}
              label={t.homes[home]}
              kind={value.home === home ? 'primary' : 'plain'}
              selected={value.home === home}
              // A second tap takes the choice back.
              onPress={() => { feel.tick(); onChange({ ...value, home: value.home === home ? null : home }); }}
              style={styles.chip}
            />
          ))}
        </View>
      </Labelled>
      {value.home === 'custom' ? (
        <Field
          label={t.customHome}
          placeholder={t.customHomePlaceholder}
          value={value.homeText}
          onChangeText={(homeText) => onChange({ ...value, homeText })}
          returnKeyType="done"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingVertical: 6 },
});
