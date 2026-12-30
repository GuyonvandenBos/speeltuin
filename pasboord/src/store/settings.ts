export interface Settings {
  language: 'auto' | 'nl' | 'en';
  applePayTip: boolean;
  haptics: boolean;
}

export const defaultSettings: Settings = { language: 'auto', applePayTip: true, haptics: true };
