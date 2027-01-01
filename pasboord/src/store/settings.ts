export interface Settings {
  language: 'auto' | 'nl' | 'en';
  applePayTip: boolean;
  haptics: boolean;
  /** The lists that come with the app are only added once, so a deleted one stays away. */
  listsAdded: boolean;
}

export const defaultSettings: Settings = { language: 'auto', applePayTip: true, haptics: true, listsAdded: false };
