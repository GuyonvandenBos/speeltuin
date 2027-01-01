import type { Checklist } from '@/lists/types';
import { sampleCards, sampleLists } from '@/testing/samples';

// A pretend iPhone that remembers which notifications are waiting.
const mockPhone = {
  granted: true,
  canAsk: true,
  waiting: new Map<string, { content: { title: string; body: string; data: object }; trigger: object }>(),
  tapped: undefined as ((r: unknown) => void) | undefined,
};
jest.mock('expo-notifications', () => {
  const pause = () => new Promise((r) => setTimeout(r, 1));
  return {
    setNotificationHandler: jest.fn(),
    IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
    getPermissionsAsync: async () => ({ granted: mockPhone.granted, canAskAgain: mockPhone.canAsk }),
    requestPermissionsAsync: async () => ({ granted: (mockPhone.granted = true) }),
    cancelAllScheduledNotificationsAsync: async () => { await pause(); mockPhone.waiting.clear(); },
    scheduleNotificationAsync: async (r: { identifier: string; content: never; trigger: never }) => {
      await pause();
      mockPhone.waiting.set(r.identifier, r);
    },
    getLastNotificationResponse: () => null,
    clearLastNotificationResponse: jest.fn(),
    addNotificationResponseReceivedListener: (l: (r: unknown) => void) => { mockPhone.tapped = l; return { remove: jest.fn() }; },
  };
});
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (to: unknown) => mockPush(to) } }));

const mockStore = { cards: sampleCards, lists: [] as Checklist[], settings: { language: 'nl' } };
let mockChanged: () => void;
jest.mock('@/store/store', () => ({
  getState: () => ({ ...mockStore }),
  subscribe: (l: () => void) => { mockChanged = l; return () => {}; },
}));

import { askToNotify, startReminders, syncReminders } from '@/lists/notify';

const weekly = sampleLists[1];
beforeEach(() => {
  Object.assign(mockPhone, { granted: true, canAsk: true });
  mockPhone.waiting.clear();
  mockStore.lists = [weekly];
});

test('the phone holds exactly the reminders of the lists', async () => {
  await syncReminders();
  expect([...mockPhone.waiting.keys()]).toEqual(['work-1', 'work-5']);
  expect(mockPhone.waiting.get('work-1')).toMatchObject({
    content: { title: 'Werk', body: 'Neem mee: Jumbo (op je telefoon)', data: { listId: 'work' } },
    trigger: { type: 'weekly', weekday: 2, hour: 7, minute: 5 },
  });
  mockStore.lists = [{ ...weekly, reminder: null }];
  await syncReminders();
  expect(mockPhone.waiting.size).toBe(0);
});

test('quick changes in a row end with the last one', async () => {
  syncReminders();
  syncReminders();
  mockStore.lists = [{ ...weekly, reminder: { kind: 'weekly', days: [3], hour: 9, minute: 0 } }];
  await syncReminders();
  expect([...mockPhone.waiting.keys()]).toEqual(['work-3']);
});

test('nothing is scheduled, and nothing asked, without permission', async () => {
  Object.assign(mockPhone, { granted: false, canAsk: false });
  await syncReminders();
  expect(mockPhone.waiting.size).toBe(0);
  expect(await askToNotify()).toBe(false);
});

test('changing a list updates the phone, and a tap opens the list', async () => {
  const stop = startReminders();
  await syncReminders();
  mockStore.lists = [{ ...weekly, name: 'Kantoor' }];
  mockChanged();
  await new Promise((r) => setTimeout(r, 650));
  expect(mockPhone.waiting.get('work-1')!.content.title).toBe('Kantoor');
  const tap = (listId: string) => mockPhone.tapped!({ notification: { request: { content: { data: { listId } } } } });
  tap('work');
  tap('deleted');
  expect(mockPush.mock.calls).toEqual([[{ pathname: '/list/[id]', params: { id: 'work' } }]]);
  stop();
});
