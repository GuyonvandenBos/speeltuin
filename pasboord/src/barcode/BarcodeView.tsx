import { useMemo } from 'react';
import { PixelRatio, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Txt } from '@/components/Txt';
import { useStrings } from '@/i18n';
import { barcodeColors } from '@/theme/colors';

import { drawToFit, encode, toPath } from './encode';
import type { Barcode } from './types';

interface Props {
  barcode: Barcode;
  maxWidth: number;
  maxHeight: number;
  label: string;
}

export function BarcodeView({ barcode, maxWidth, maxHeight, label }: Props) {
  const { type, data } = barcode;
  const t = useStrings();
  const { height: screen } = useWindowDimensions();
  const drawing = useMemo(() => {
    const ratio = PixelRatio.get();
    try {
      const d = drawToFit(encode({ type, data }), maxWidth * ratio, maxHeight * ratio, screen * 0.65 * ratio);
      return { ...d, path: toPath(d.rects), ratio };
    } catch {
      return null;
    }
  }, [type, data, maxWidth, maxHeight, screen]);

  if (!drawing) return <Txt style={{ color: barcodeColors.ink, padding: 20 }}>{t.cannotDraw}</Txt>;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg
        width={drawing.width / drawing.ratio}
        height={drawing.height / drawing.ratio}
        viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      >
        <Path d={drawing.path} fill={barcodeColors.ink} />
      </Svg>
    </View>
  );
}
