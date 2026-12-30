import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';

import { useBrightScreen } from '@/hooks/useBrightScreen';

let screen = 0.4;
jest.mock('expo-brightness', () => ({ getBrightnessAsync: jest.fn(), setBrightnessAsync: jest.fn() }));
jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: jest.fn(), deactivateKeepAwake: jest.fn() }));

let change: (state: string) => void;
beforeEach(() => {
  screen = 0.4;
  jest.clearAllMocks();
  jest.mocked(Brightness.getBrightnessAsync).mockImplementation(async () => screen);
  jest.mocked(Brightness.setBrightnessAsync).mockImplementation(async (v) => { screen = v; });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, cb) => {
    change = cb as typeof change;
    return { remove: jest.fn() } as never;
  });
});

function Card() {
  useBrightScreen(true);
  return null;
}
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });

test('goes bright when a card opens and back when it closes', async () => {
  let card!: ReactTestRenderer;
  act(() => { card = create(<Card />); });
  await settle();
  expect(screen).toBe(1);
  expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
  act(() => card.unmount());
  await settle();
  expect(screen).toBe(0.4);
  expect(deactivateKeepAwake).toHaveBeenCalledTimes(1);
});

test('restores in the background and picks up a brightness changed meanwhile', async () => {
  let card!: ReactTestRenderer;
  act(() => { card = create(<Card />); });
  await settle();
  change('inactive');
  change('background');
  await settle();
  expect(screen).toBe(0.4);
  screen = 0.7;
  change('active');
  await settle();
  expect(screen).toBe(1);
  act(() => card.unmount());
  await settle();
  expect(screen).toBe(0.7);
});

test('closing at once still restores', async () => {
  let card!: ReactTestRenderer;
  act(() => { card = create(<Card />); });
  act(() => card.unmount());
  await settle();
  expect(screen).toBe(0.4);
});
