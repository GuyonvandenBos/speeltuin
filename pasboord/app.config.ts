import type { ExpoConfig } from 'expo/config';

// The visible name lives in one place: src/config/app-name.json.
import appName from './src/config/app-name.json';

const config: ExpoConfig = {
  name: appName.name,
  // Never change the slug: Expo Go stores the cards under it, so a new slug looks like an empty app.
  slug: 'pasboord',
  scheme: 'pasboord',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: { supportsTablet: false },
  web: { favicon: './assets/favicon.png' },
  plugins: ['expo-router', 'expo-status-bar', 'expo-font', 'expo-splash-screen', 'expo-localization'],
  experiments: { typedRoutes: true },
};

export default config;
