import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { flagColors, useTheme } from '@/theme/colors';

import { FLAG_HEIGHT, flags, type FlagDesign, type FlagId } from './flags';

/** Decorative: the card name next to it already says which card it is. */
export const Flag = memo(function Flag({ id, height }: { id: FlagId; height: number }) {
  const theme = useTheme();
  const flag: FlagDesign = flags[id];
  return (
    <Svg
      width={(flag.width / FLAG_HEIGHT) * height}
      height={height}
      viewBox={`0 0 ${flag.width} ${FLAG_HEIGHT}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {flag.parts.map(([color, d], i) => (
        <Path key={i} d={d} fill={flagColors[color]} />
      ))}
      <Path d={flag.edge} fill="none" stroke={theme.flagEdge} strokeWidth={2} />
    </Svg>
  );
});
