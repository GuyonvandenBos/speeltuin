import {
  AtkinsonHyperlegibleNext_400Regular,
} from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import {
  AtkinsonHyperlegibleNext_600SemiBold,
} from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { FamiljenGrotesk_700Bold } from '@expo-google-fonts/familjen-grotesk/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { startReminders } from '@/lists/notify';
import { useTheme } from '@/theme/colors';

SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const theme = useTheme();
  const [loaded, error] = useFonts({
    FamiljenGrotesk_700Bold,
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
  });
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  useEffect(() => (ready ? startReminders() : undefined), [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        {/* No screen transition: the barcode is there at once, only the card itself moves. */}
        <Stack.Screen name="card/[id]" options={{ animation: 'none' }} />
        <Stack.Screen name="add" options={{ animation: 'fade' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
