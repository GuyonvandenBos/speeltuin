import Svg, { Path } from 'react-native-svg';

const paths = {
  plus: 'M12 4v16M4 12h16',
  close: 'M5 5l14 14M19 5L5 19',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L21 21',
};

export function Icon({ name, color, size = 24 }: { name: keyof typeof paths; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={paths[name]} stroke={color} strokeWidth={2.25} strokeLinecap="square" fill="none" />
    </Svg>
  );
}
