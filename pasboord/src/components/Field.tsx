import type { ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/colors';
import { fonts } from '@/theme/type';

import { Txt } from './Txt';

export function Labelled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="strong">{label}{hint ? <Txt muted>{`  ${hint}`}</Txt> : null}</Txt>
      {children}
    </View>
  );
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const theme = useTheme();
  return (
    <Labelled label={label} hint={hint}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        {...input}
        style={[styles.input, { color: theme.text, backgroundColor: theme.field, borderColor: theme.line }]}
      />
    </Labelled>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 54, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderRadius: 6, fontFamily: fonts.body, fontSize: 18 },
});
