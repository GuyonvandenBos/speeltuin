import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

const TAG = 'open-card';

/**
 * Full brightness and no sleep while a card is on screen. Both go back as soon as the card closes
 * or the app is no longer in front, which includes pulling down Control Centre.
 */
export function useBrightScreen(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;

    let before: number | null = null;
    // One step at a time, so a quick open and close can never save "100%" as the old brightness.
    let queue: Promise<void> = Promise.resolve();
    const next = (step: () => Promise<void>) => {
      queue = queue.then(step).catch(() => {});
    };

    const brighten = () =>
      next(async () => {
        if (before !== null) return;
        before = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(1);
        await activateKeepAwakeAsync(TAG);
      });

    const restore = () =>
      next(async () => {
        if (before === null) return;
        const old = before;
        before = null;
        await Brightness.setBrightnessAsync(old);
        await deactivateKeepAwake(TAG);
      });

    if (AppState.currentState !== 'background') brighten();
    const sub = AppState.addEventListener('change', (state) => (state === 'active' ? brighten() : restore()));
    return () => {
      sub.remove();
      restore();
    };
  }, [enabled]);
}
