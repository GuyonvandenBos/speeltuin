import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getState } from '@/store/store';

// iOS itself keeps the phone still in Low Power Mode and while the camera is on.
const play = (effect: () => Promise<void>) => {
  if (Platform.OS !== 'web' && getState().settings.haptics) effect().catch(() => {});
};

export const feel = {
  tick: () => play(() => Haptics.selectionAsync()),
  bump: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  success: () => play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
