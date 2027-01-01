import { Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme/colors';
import { fonts } from '@/theme/type';

const variants = {
  display: { fontFamily: fonts.title, fontSize: 42, lineHeight: 46, letterSpacing: -1.2 },
  title: { fontFamily: fonts.title, fontSize: 25, lineHeight: 29, letterSpacing: -0.5 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyStrong, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
} as const;

interface Props extends TextProps {
  variant?: keyof typeof variants;
  muted?: boolean;
}

export function Txt({ variant = 'body', muted, style, ...rest }: Props) {
  const theme = useTheme();
  return <Text {...rest} style={[variants[variant], { color: muted ? theme.muted : theme.text }, style]} />;
}
