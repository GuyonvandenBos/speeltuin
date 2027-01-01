import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/colors';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

interface Props {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  /** With an icon, the label is only read aloud by VoiceOver. */
  icon?: IconName;
  filled?: boolean;
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, kind = 'plain', icon, filled, selected, disabled, style }: Props) {
  const theme = useTheme();
  const color = kind === 'primary' ? theme.onAction : kind === 'danger' ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary'
          ? { backgroundColor: theme.action, borderColor: theme.action }
          : { backgroundColor: theme.field, borderColor: theme.line },
        { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} color={color} filled={filled} /> : <Txt variant="strong" style={{ color, textAlign: 'center' }}>{label}</Txt>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 54, minWidth: 54, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
