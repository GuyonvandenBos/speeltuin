import Svg, { Path } from 'react-native-svg';

const paths = {
  plus: 'M12 4v16M4 12h16',
  close: 'M5 5l14 14M19 5L5 19',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L21 21',
  sliders: 'M3 7h9M18 7h3M3 17h3M12 17h9M15 4.5v5M9 14.5v5',
  star: 'M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.300 3 1.1-6L3.400 9.800l6-.8z',
  pencil: 'M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z',
  handle: 'M4 9h16M4 15h16',
  torch: 'M8 3h8v4l-2 3v11h-4V10L8 7z',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5',
  keyboard: 'M3 6h18v12H3zM7 10h.010M11 10h.010M15 10h.010M8 14h8',
  card: 'M3 6h18v12H3z',
  check: 'M4 12.500l5.500 5.500L20 6.500',
  list: 'M10 6h11M10 12h11M10 18h11M3 6l1.500 1.500L7 4.500M3 12l1.500 1.500L7 10.500M3 18l1.500 1.500L7 16.500',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4',
  pin: 'M12 21l-6-8a7 7 0 1 1 12 0zM12 7.500v3',
};

export type IconName = keyof typeof paths;

interface Props { name: IconName; color: string; size?: number; filled?: boolean }

export function Icon({ name, color, size = 24, filled }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={paths[name]} stroke={color} strokeWidth={2} strokeLinecap="square" fill={filled ? color : 'none'} />
    </Svg>
  );
}
