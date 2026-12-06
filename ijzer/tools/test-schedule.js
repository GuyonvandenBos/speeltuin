// Test wanneer de Worker welke melding stuurt (tijdzones, vensters, niet dubbel, al getraind).
import assert from 'node:assert/strict';
import { dueEvent, localParts } from '../worker/index.js';
import { MOTIVATIE, volgende } from '../public/js/messages.js';

const days = {};
for (let d = 0; d < 7; d++) days[d] = { on: false, time: '18:00', label: '' };
days[1] = { on: true, time: '18:00', label: 'Push' }; // maandag
days[3] = { on: true, time: '07:30', label: '' };     // woensdag
const schedule = { days, remindOn: true, remindAt: '08:00', preOn: true, preMin: 60 };
const dev = (extra = {}) => ({ tz: 'Europe/Amsterdam', schedule: JSON.stringify(schedule), sent: '{}', done_date: null, ...extra });

// Maandag 7 december 2026, Amsterdam = UTC+1 in de winter.
const at = (iso) => new Date(iso);
assert.deepEqual(localParts(at('2026-12-07T07:00:00Z'), 'Europe/Amsterdam'), { date: '2026-12-07', dow: 1, minutes: 480 });

assert.equal(dueEvent(dev(), at('2026-12-07T06:55:00Z')), null, 'te vroeg');
let ev = dueEvent(dev(), at('2026-12-07T07:00:00Z'));
assert.equal(ev.type, 'r'); assert.deepEqual(ev.keys, ['r']);
assert.equal(dueEvent(dev({ sent: '{"r":"2026-12-07"}' }), at('2026-12-07T07:05:00Z')), null, 'niet dubbel');
assert.equal(dueEvent(dev(), at('2026-12-07T09:01:00Z')), null, 'venster voorbij');
ev = dueEvent(dev({ sent: '{"r":"2026-12-07"}' }), at('2026-12-07T16:00:00Z'));
assert.equal(ev.type, 'p', 'een uur voor 18:00');
assert.equal(dueEvent(dev({ done_date: '2026-12-07' }), at('2026-12-07T16:00:00Z')), null, 'al getraind');
assert.equal(dueEvent(dev(), at('2026-12-08T07:00:00Z')), null, 'dinsdag is rustdag');
// Woensdag om 07:30: herinnering om 08:00 valt na de training, dus alleen 06:30 voor-melding.
ev = dueEvent(dev(), at('2026-12-09T05:30:00Z'));
assert.equal(ev.type, 'p');
assert.equal(dueEvent(dev({ sent: '{"p":"2026-12-09"}' }), at('2026-12-09T07:00:00Z')), null, 'geen herinnering na de training');
// Laat aangemeld: beide verstreken, alleen de laatste sturen, beide markeren.
const s2 = { ...schedule, days: { ...days, 1: { on: true, time: '09:00', label: '' } } };
ev = dueEvent({ ...dev(), schedule: JSON.stringify(s2) }, at('2026-12-07T07:10:00Z'));
assert.equal(ev.type, 'p'); assert.deepEqual(ev.keys.sort(), ['p', 'r']);
// Andere tijdzone: New York maandag 08:00 = 13:00 UTC.
ev = dueEvent(dev({ tz: 'America/New_York' }), at('2026-12-07T13:00:00Z'));
assert.equal(ev.type, 'r');
// Zomertijd: 29 maart 2027 (maandag) is Amsterdam UTC+2.
ev = dueEvent(dev(), at('2027-03-29T06:00:00Z'));
assert.equal(ev.type, 'r');
console.log('ok  planning: tijden, vensters, tijdzones, zomertijd, niet dubbel, al getraind');

// Kaartspel: elk bericht precies één keer per ronde, geen directe herhaling bij een nieuwe ronde.
let st = null; const seen = new Set(); let last = -1;
for (let i = 0; i < MOTIVATIE.length; i++) { const r = volgende(st, MOTIVATIE.length); st = r.state; seen.add(r.idx); last = r.idx; }
assert.equal(seen.size, MOTIVATIE.length);
for (let k = 0; k < 200; k++) {
  const r = volgende(st, MOTIVATIE.length); assert.notEqual(r.idx, last); st = r.state;
  for (let i = 1; i < MOTIVATIE.length; i++) st = volgende(st, MOTIVATIE.length).state;
  last = st.order[st.order.length - 1];
}
assert.equal(new Set(MOTIVATIE).size, MOTIVATIE.length, 'geen dubbele berichten');
console.log(`ok  ${MOTIVATIE.length} unieke motivatieberichten, rouleren zonder herhaling`);
