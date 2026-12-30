import { useMemo } from 'react';
import { PixelRatio, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { barcodeColors } from '@/theme/colors';

import { draw, encode, toPath } from './encode';
import type { Barcode } from './types';

interface Props {
  barcode: Barcode;
  maxWidth: number;
  maxHeight: number;
  label: string;
}

export function BarcodeView({ barcode, maxWidth, maxHeight, label }: Props) {
  const { type, data } = barcode;
  const drawing = useMemo(() => {
    const ratio = PixelRatio.get();
    const d = draw(encode({ type, data }), maxWidth * ratio, maxHeight * ratio);
    return { ...d, path: toPath(d.rects), ratio };
  }, [type, data, maxWidth, maxHeight]);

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
