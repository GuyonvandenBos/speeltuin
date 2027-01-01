import DateTimePicker from '@react-native-community/datetimepicker';

import { useStrings } from '@/i18n';
import { useTheme } from '@/theme/colors';

interface Props { mode: 'date' | 'time'; value: Date; label: string; onChange: (value: Date) => void }

/** The iPhone's own picker for a day or a time. */
export function DateField({ mode, value, label, onChange }: Props) {
  const theme = useTheme();
  const t = useStrings();
  return (
    <DateTimePicker
      mode={mode}
      value={value}
      display="compact"
      locale={t.locale}
      themeVariant={theme.dark ? 'dark' : 'light'}
      accessibilityLabel={label}
      minimumDate={mode === 'date' ? new Date() : undefined}
      onValueChange={(_event, date) => onChange(date)}
      style={{ alignSelf: 'flex-start' }}
    />
  );
}
