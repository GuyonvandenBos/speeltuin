import type { ExpoConfig } from 'expo/config';

// The visible name lives in one place: src/config/app-name.json.
import appName from './src/config/app-name.json';

// The project at expo.dev. Not a secret: publishing still needs an access token.
const projectId = '03fc30dc-3636-4a32-96c2-048dcecd2822';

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
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-font',
    'expo-splash-screen',
    'expo-localization',
    'expo-asset',
    'expo-sqlite',
    'expo-sharing',
    'expo-notifications',
    '@react-native-community/datetimepicker',
    // Only used in an own build. In Expo Go the questions are asked in Expo Go's own words.
    ['expo-camera', { cameraPermission: 'To scan the barcode on your card.', microphonePermission: false, recordAudioAndroid: false }],
    ['expo-image-picker', { photosPermission: false, cameraPermission: 'To take a photo of your card.', microphonePermission: false }],
  ],
  experiments: { typedRoutes: true },
  // Expo Go only opens updates made for its own SDK version.
  runtimeVersion: { policy: 'sdkVersion' },
  updates: { url: `https://u.expo.dev/${projectId}` },
  extra: { eas: { projectId } },
};

export default config;
