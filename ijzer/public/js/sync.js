// Contact met de server: pushmeldingen aanmelden, planning doorgeven, reservekopie.
import { state, save, routineById, replaceState } from './store.js';
import { dateKey } from './stats.js';

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const randomKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Sync-code: sleutel van de reservekopie. Mag je op een nieuw toestel invullen.
export function secret() {
  if (!state.sync.secret) { state.sync.secret = randomKey(); save(true); }
  return state.sync.secret;
}

// Apparaatsleutel: alleen voor de meldingen van dit toestel, gaat nooit mee in een kopie.
function deviceKey() {
  if (!state.sync.device) { state.sync.device = randomKey(); save(true); }
  return state.sync.device;
}

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let data = {};
  try { data = await res.json(); } catch { /* geen json */ }
  if (!res.ok || !data.ok) throw new Error(data.error || `Server gaf status ${res.status}.`);
  return data;
}

function b64ToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

// Planning zoals de server hem nodig heeft (met de naam van het schema als label).
function schedulePayload() {
  const s = state.schedule;
  const days = {};
  for (let d = 0; d < 7; d++) {
    const day = s.days[d];
    const r = day.routineId ? routineById(day.routineId) : null;
    days[d] = { on: !!day.on, time: day.time, label: r ? r.name : '' };
  }
  return { days, remindOn: s.remindOn, remindAt: s.remindAt, preOn: s.preOn, preMin: s.preMin };
}

let cfgPromise = null;
const config = () => (cfgPromise ||= fetch('/api/config').then((r) => r.json()).catch((e) => { cfgPromise = null; throw e; }));
config().catch(() => {}); // alvast ophalen

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Amsterdam';

async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

// Vraagt toestemming en meldt dit apparaat aan. Gooit een fout met uitleg als het niet lukt.
export async function enablePush() {
  if (isIOS() && !isStandalone()) {
    throw new Error('Op iPhone werken meldingen alleen als je IJzer op je beginscherm zet: tik op Deel en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm en zet meldingen opnieuw aan.');
  }
  if (!pushSupported()) throw new Error('Deze browser ondersteunt geen pushmeldingen. Probeer Chrome, Edge, Firefox of Safari (iOS 16.4 of nieuwer).');
  // Eerst de toestemming vragen, zonder await ervoor: Safari eist dat dit direct op de tik volgt.
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Je hebt meldingen geweigerd. Zet ze aan in de instellingen van je browser of telefoon voor deze site, en probeer opnieuw.');
  const cfg = await config();
  if (!cfg.vapidPublicKey) throw new Error('Pushmeldingen zijn op de server nog niet ingesteld.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Abonnement met een andere serversleutel? Opnieuw aanmaken.
    const key = sub.options && sub.options.applicationServerKey;
    if (key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== cfg.vapidPublicKey) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.vapidPublicKey) });
  await post('/api/device', { secret: deviceKey(), tz: tz(), schedule: schedulePayload(), subscription: sub.toJSON() });
  state.sync.pushOn = true;
  save(true);
}

export async function disablePush() {
  const sub = await currentSubscription().catch(() => null);
  if (sub) await sub.unsubscribe().catch(() => {});
  state.sync.pushOn = false;
  save(true);
  await post('/api/device/remove', { secret: deviceKey() }).catch(() => {});
}

// Stuurt de actuele planning naar de server (na elke wijziging, en bij het openen van de app).
let syncTimer = null;
export function syncSchedule(delay = 800) {
  if (!state.sync.pushOn) return Promise.resolve();
  clearTimeout(syncTimer);
  return new Promise((resolve) => {
    syncTimer = setTimeout(async () => {
      try {
        let sub = await currentSubscription();
        if (!sub && Notification.permission === 'granted') {
          // Het abonnement is verlopen of door de browser opgeruimd: stil vernieuwen.
          await enablePush();
          return resolve();
        }
        if (!sub) { state.sync.pushOn = false; save(true); return resolve(); }
        await post('/api/device', { secret: deviceKey(), tz: tz(), schedule: schedulePayload(), subscription: sub.toJSON() });
      } catch (e) {
        console.warn('Planning doorgeven mislukt', e);
      }
      resolve();
    }, delay);
  });
}

export const testPush = () => post('/api/test', { secret: deviceKey() });

export function markDoneToday() {
  if (!state.sync.pushOn) return;
  post('/api/done', { secret: deviceKey(), date: dateKey() }).catch(() => {});
}

// Reservekopie (zonder de sync-code zelf en zonder een lopende training).
export async function backupNow() {
  const copy = { ...state, sync: { autoBackup: state.sync.autoBackup }, active: null };
  const res = await post('/api/backup', { secret: secret(), data: JSON.stringify(copy) });
  state.sync.lastBackup = res.updatedAt;
  save(true);
}

export async function restoreFrom(code) {
  code = code.trim();
  const res = await post('/api/backup/get', { secret: code });
  const data = JSON.parse(res.data);
  const keep = state.sync;
  data.sync = { ...keep, autoBackup: !!(data.sync && data.sync.autoBackup) || keep.autoBackup, secret: code, lastBackup: res.updatedAt };
  replaceState(data);
  if (keep.pushOn) await syncSchedule(0);
}
