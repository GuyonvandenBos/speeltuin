import { useMemo } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { feel } from './haptics';
import { createScrollFeel } from './scrollFeel';

/** Spread onto a ScrollView. It also lets the page give a little sideways, as it does up and down. */
export function useScrollFeel() {
  return useMemo(() => {
    const move = createScrollFeel(feel.tick, feel.bump);
    return {
      alwaysBounceVertical: true,
      alwaysBounceHorizontal: true,
      directionalLockEnabled: true,
      showsHorizontalScrollIndicator: false,
      scrollEventThrottle: 16,
      onScroll: ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) =>
        move({
          x: e.contentOffset.x,
          y: e.contentOffset.y,
          max: e.contentSize.height - e.layoutMeasurement.height,
          time: Date.now(),
        }),
    };
  }, []);
}
