import { en, nl } from '@/i18n/strings';
import { describeReminder, planReminders } from '@/lists/reminders';
import type { Checklist } from '@/lists/types';
import { sampleCards, sampleLists } from '@/testing/samples';

const now = new Date(2027, 0, 4, 12, 0);
const [holiday, work] = sampleLists;

test('a weekly reminder becomes one notification per day, counted the iPhone way', () => {
  const every: Checklist = { ...work, reminder: { kind: 'weekly', days: [1, 6, 7], hour: 7, minute: 5 } };
  expect(planReminders([every], sampleCards, nl, now).map((n) => n.when)).toEqual([
    { weekday: 2, hour: 7, minute: 5 }, // Monday
    { weekday: 7, hour: 7, minute: 5 }, // Saturday
    { weekday: 1, hour: 7, minute: 5 }, // Sunday
  ]);
});

test('a reminder for one day uses local time and disappears once it has passed', () => {
  const [planned] = planReminders([holiday], [], nl, now);
  expect(planned.when).toEqual({ date: new Date(2027, 6, 9, 20, 0) });
  expect(planReminders([holiday], [], nl, new Date(2027, 6, 9, 20, 0))).toEqual([]);
});

test('the notification says what to bring and where it is', () => {
  const [a] = planReminders([holiday], [], nl, now);
  expect(a).toMatchObject({ title: 'Vakantie', body: 'Neem mee: Zorgpas (portemonnee), Paspoort (bureaula)' });
  const [b] = planReminders([work], sampleCards, en, now);
  expect(b.body).toBe('Bring: Jumbo (on your phone)');
  const many = { ...holiday, items: Array.from({ length: 7 }, (_, i) => ({ ...holiday.items[0], id: `${i}`, text: `Ding ${i}`, home: null })) };
  expect(planReminders([many], [], nl, now)[0].body).toBe('Neem mee: Ding 0, Ding 1, Ding 2, Ding 3, Ding 4 en nog 2');
});

test('ids are unique, so one reminder never overwrites another', () => {
  const ids = planReminders(sampleLists, sampleCards, nl, now).map((n) => n.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('reminders read like ordinary language', () => {
  const weekly = (...days: number[]) => describeReminder({ kind: 'weekly', days, hour: 7, minute: 5 }, nl, now);
  expect(weekly(2)).toBe('Elke dinsdag om 07:05');
  expect(weekly(5, 1)).toBe('Elke maandag en vrijdag om 07:05');
  expect(weekly(1, 2, 3, 4, 5)).toBe('Elke werkdag om 07:05');
  expect(weekly(1, 2, 3, 4, 5, 6, 7)).toBe('Elke dag om 07:05');
  expect(describeReminder(holiday.reminder, nl, now)).toBe('vrijdag 9 juli om 20:00');
  expect(describeReminder(null, nl, now)).toBe('Geen herinnering');
});
