import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { stringsFor } from '@/i18n/language';
import { getState, subscribe } from '@/store/store';

import { planReminders } from './reminders';

// Also show a reminder while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const allowed = (p: Notifications.NotificationPermissionsStatus) =>
  p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;

export const mayNotify = async () => allowed(await Notifications.getPermissionsAsync());

/** Asks the first time. After a "no", iOS only lets the user change it in its own settings. */
export async function askToNotify(): Promise<boolean> {
  const now = await Notifications.getPermissionsAsync();
  if (allowed(now)) return true;
  if (!now.canAskAgain) return false;
  return allowed(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
}

export const openPhoneSettings = () => Linking.openSettings();

/** Makes the waiting notifications match the lists: everything off, then everything on again. */
async function sync() {
  if (!(await mayNotify())) return;
  const { lists, cards, settings } = getState();
  await Notifications.cancelAllScheduledNotificationsAsync();
  const { WEEKLY, DATE } = Notifications.SchedulableTriggerInputTypes;
  for (const { id, listId, title, body, when } of planReminders(lists, cards, stringsFor(settings), new Date())) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, sound: 'default', data: { listId } },
      trigger: 'date' in when ? { type: DATE, date: when.date } : { type: WEEKLY, ...when },
    });
  }
}

// One at a time, or two syncs could each cancel half of the other.
let queue: Promise<void> = Promise.resolve();
export const syncReminders = () => (queue = queue.then(sync).catch(() => {}));

/** Keeps reminders up to date and opens the right list when one is tapped. Returns how to stop. */
export function startReminders(): () => void {
  syncReminders();
  let last = getState();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = subscribe(() => {
    const now = getState();
    const same = now.lists === last.lists && now.cards === last.cards && now.settings.language === last.settings.language;
    last = now;
    if (same) return;
    clearTimeout(timer);
    timer = setTimeout(syncReminders, 500);
  });

  const open = (response: Notifications.NotificationResponse | null) => {
    const listId = response?.notification.request.content.data?.listId;
    if (!getState().lists.some((l) => l.id === listId)) return;
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: '/list/[id]', params: { id: listId as string } });
  };
  // The tap that started the app, and every tap after that.
  const first = setTimeout(() => open(Notifications.getLastNotificationResponse()), 0);
  const taps = Notifications.addNotificationResponseReceivedListener(open);

  return () => {
    clearTimeout(first);
    clearTimeout(timer);
    unsubscribe();
    taps.remove();
  };
}
