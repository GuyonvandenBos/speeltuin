/**
 * IJzer: workout-tracker als Cloudflare Worker.
 *
 * - Levert de app (map public/) uit; tools/build.js bundelt die in files.gen.js.
 * - /api/*: apparaten aanmelden voor pushmeldingen met hun trainingsplanning, testmelding,
 *   "vandaag getraind" doorgeven, en een reservekopie van de trainingsdata (optioneel).
 * - Cron (elke 5 minuten): stuurt op trainingsdagen een herinnering en een motivatiebericht
 *   vlak voor de training, in de tijdzone van het apparaat.
 *
 * Een apparaat identificeert zich met een willekeurig geheim (sync-code) dat alleen op het
 * apparaat staat. De database bewaart daarvan alleen de SHA-256-hash.
 *
 * Opslag: Workers KV (binding KV). Sleutels: dev:<hash> = apparaat met planning en push-abonnement,
 * bak:<hash> = reservekopie.
 *
 * Instellingen: vars VAPID_PUBLIC_KEY en VAPID_SUBJECT, secret VAPID_PRIVATE_JWK (JSON).
 * DEV=1 zet testroutes aan (alleen lokaal).
 */
import { sendPush, endpointAllowed } from './push.js';
import { FILES } from './files.gen.js';
import { MOTIVATIE, TITELS_HERINNERING, TITELS_VOOR, volgende } from '../public/js/messages.js';

const MAX_BODY = 1024 * 1024; // 1 MB, ook de grens voor een reservekopie
const SECRET_RE = /^[A-Za-z0-9_-]{32,64}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const WINDOW_MIN = 120; // zo lang na het geplande moment mag een gemiste melding nog

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return serveStatic(request, url);
    try {
      return await api(request, env, ctx, url);
    } catch (err) {
      if (err instanceof HttpError) return json({ ok: false, error: err.message }, err.status);
      console.error(err);
      return json({ ok: false, error: 'Er ging iets mis op de server.' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(tick(env, new Date(event.scheduledTime)));
  },
};

// ---------- Opslag (KV) ----------
const getDevice = async (env, id) => env.KV.get('dev:' + id, 'json');
const putDevice = (env, id, d) => env.KV.put('dev:' + id, JSON.stringify(d));
const delDevice = (env, id) => env.KV.delete('dev:' + id);
async function listDevices(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.KV.list({ prefix: 'dev:', cursor });
    for (const k of page.keys) {
      const d = await env.KV.get(k.name, 'json');
      if (d && d.endpoint) out.push({ ...d, id: k.name.slice(4) });
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}

// ---------- Statische bestanden (gebundeld door tools/build.js) ----------
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const decoded = new Map();
function serveStatic(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: SECURITY });
  let path = url.pathname === '/' ? '/index.html' : url.pathname;
  let file = FILES[path];
  if (!file && !/\.[a-z0-9]+$/i.test(path)) { path = '/index.html'; file = FILES[path]; }
  if (!file) return new Response('Niet gevonden', { status: 404, headers: { ...SECURITY, 'Content-Type': 'text/plain; charset=utf-8' } });
  const headers = {
    ...SECURITY,
    'Content-Type': file.type,
    ETag: file.etag,
    'Cache-Control': path === '/sw.js' ? 'no-cache' : 'public, max-age=0, must-revalidate',
  };
  if (request.headers.get('If-None-Match') === file.etag) return new Response(null, { status: 304, headers });
  if (!decoded.has(path)) decoded.set(path, Uint8Array.from(atob(file.b64), (c) => c.charCodeAt(0)));
  return new Response(request.method === 'HEAD' ? null : decoded.get(path), { headers });
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function readJson(request) {
  if (request.method !== 'POST') throw new HttpError(405, 'Alleen POST.');
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > MAX_BODY) throw new HttpError(413, 'Te groot.');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'Te groot.');
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'Ongeldige JSON.'); }
}

async function deviceId(secret) {
  if (typeof secret !== 'string' || !SECRET_RE.test(secret)) throw new HttpError(400, 'Ongeldige sync-code.');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function vapid(env) {
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) throw new HttpError(503, 'Pushmeldingen zijn op de server nog niet ingesteld.');
  return {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK),
    subject: env.VAPID_SUBJECT || 'https://ijzer.app',
  };
}

async function api(request, env, ctx, url) {
  const p = url.pathname;
  if (p === '/api/health') return json({ ok: true });
  if (p === '/api/config') return json({ ok: true, vapidPublicKey: env.VAPID_PUBLIC_KEY || null });

  if (p === '/api/device') {
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    const tz = cleanTz(body.tz);
    const schedule = cleanSchedule(body.schedule);
    const sub = body.subscription ? cleanSubscription(body.subscription, env.DEV === '1') : null;
    const old = await getDevice(env, id);
    const next = {
      ...(old || { sent: {}, done_date: null, deck: null, created_at: Date.now() }),
      endpoint: sub?.endpoint ?? null, p256dh: sub?.p256dh ?? null, auth: sub?.auth ?? null,
      tz, schedule, fails: 0,
    };
    // Alleen schrijven als er iets veranderd is (KV heeft een schrijflimiet per dag).
    const same = old && ['endpoint', 'p256dh', 'auth', 'tz'].every((k) => old[k] === next[k]) && JSON.stringify(old.schedule) === JSON.stringify(schedule) && !old.fails;
    if (!same) await putDevice(env, id, { ...next, updated_at: Date.now() });
    return json({ ok: true, push: !!sub });
  }

  if (p === '/api/device/remove') {
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    await delDevice(env, id);
    return json({ ok: true });
  }

  if (p === '/api/done') {
    // De app meldt dat er vandaag getraind is: dan geen herinneringen meer voor vandaag.
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    if (typeof body.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) throw new HttpError(400, 'Ongeldige datum.');
    const d = await getDevice(env, id);
    if (d && d.done_date !== body.date) await putDevice(env, id, { ...d, done_date: body.date });
    return json({ ok: true });
  }

  if (p === '/api/test') {
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    const row = await getDevice(env, id);
    if (!row || !row.endpoint) throw new HttpError(404, 'Dit apparaat is niet aangemeld voor meldingen.');
    const { payload, deck } = buildPayload('test', row, null);
    const res = await sendPush(row, payload, vapid(env), { ttl: 600 });
    if (res.gone) await putDevice(env, id, { ...row, endpoint: null });
    else await putDevice(env, id, { ...row, deck });
    if (res.status >= 300) throw new HttpError(502, `De pushdienst weigerde het bericht (status ${res.status}).`);
    return json({ ok: true });
  }

  if (p === '/api/backup') {
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    if (typeof body.data !== 'string' || body.data.length > MAX_BODY - 1000) throw new HttpError(413, 'Reservekopie te groot.');
    const updatedAt = Date.now();
    await env.KV.put('bak:' + id, body.data, { metadata: { updatedAt } });
    return json({ ok: true, updatedAt });
  }

  if (p === '/api/backup/get') {
    const body = await readJson(request);
    const id = await deviceId(body.secret);
    const { value, metadata } = await env.KV.getWithMetadata('bak:' + id);
    if (value == null) throw new HttpError(404, 'Geen reservekopie gevonden voor deze sync-code.');
    return json({ ok: true, data: value, updatedAt: metadata?.updatedAt || null });
  }

  if (p === '/api/dev/tick' && env.DEV === '1') {
    const body = await readJson(request);
    const sent = await tick(env, new Date(body.now || Date.now()));
    return json({ ok: true, sent });
  }

  throw new HttpError(404, 'Niet gevonden.');
}

function cleanTz(tz) {
  if (typeof tz !== 'string' || tz.length > 64) throw new HttpError(400, 'Ongeldige tijdzone.');
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { throw new HttpError(400, 'Onbekende tijdzone.'); }
  return tz;
}

function cleanSchedule(s) {
  if (!s || typeof s !== 'object') throw new HttpError(400, 'Planning ontbreekt.');
  const days = {};
  for (let d = 0; d < 7; d++) {
    const day = (s.days && s.days[d]) || {};
    days[d] = {
      on: !!day.on,
      time: TIME_RE.test(day.time) ? day.time : '18:00',
      label: typeof day.label === 'string' ? day.label.slice(0, 40) : '',
    };
  }
  return {
    days,
    remindOn: !!s.remindOn,
    remindAt: TIME_RE.test(s.remindAt) ? s.remindAt : '08:00',
    preOn: !!s.preOn,
    preMin: Math.max(5, Math.min(240, Math.round(Number(s.preMin) || 60))),
  };
}

function cleanSubscription(sub, dev = false) {
  const endpoint = sub.endpoint;
  const p256dh = sub.keys?.p256dh;
  const auth = sub.keys?.auth;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !(endpointAllowed(endpoint) || (dev && /^http:\/\/127\.0\.0\.1:\d+\//.test(endpoint)))) throw new HttpError(400, 'Onbekende pushdienst.');
  if (typeof p256dh !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh)) throw new HttpError(400, 'Ongeldige sleutel.');
  if (typeof auth !== 'string' || !/^[A-Za-z0-9_-]{16,32}$/.test(auth)) throw new HttpError(400, 'Ongeldige sleutel.');
  return { endpoint, p256dh, auth };
}

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// Lokale datum, weekdag en minuut van de dag in een tijdzone.
export function localParts(date, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, dow, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

// Welke melding is nu aan de beurt voor dit apparaat? Geeft null of { type, keys, day }.
export function dueEvent(device, now) {
  const schedule = typeof device.schedule === 'string' ? JSON.parse(device.schedule) : device.schedule;
  const sent = typeof device.sent === 'string' ? JSON.parse(device.sent || '{}') : (device.sent || {});
  const local = localParts(now, device.tz);
  const day = schedule.days[local.dow];
  if (!day || !day.on) return null;
  if (device.done_date === local.date) return null; // vandaag al getraind
  const train = toMin(day.time);
  const events = [];
  if (schedule.remindOn && toMin(schedule.remindAt) < train) events.push({ type: 'r', at: toMin(schedule.remindAt) });
  if (schedule.preOn) events.push({ type: 'p', at: Math.max(0, train - schedule.preMin) });
  const due = events.filter((e) => local.minutes >= e.at && local.minutes < e.at + WINDOW_MIN && sent[e.type] !== local.date);
  if (!due.length) return null;
  // Twee tegelijk te laat (bijv. net aangemeld)? Stuur alleen de laatste en markeer beide.
  const last = due[due.length - 1];
  // Een herinnering die al door de voor-trainingsmelding is ingehaald, slaan we over.
  const passed = events.filter((e) => local.minutes >= e.at && sent[e.type] !== local.date).map((e) => e.type);
  return { type: last.type, keys: [...new Set([...passed, last.type])], day, date: local.date, train };
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function buildPayload(type, device, ev) {
  const deckState = typeof device.deck === 'string' ? JSON.parse(device.deck) : device.deck;
  const { idx, state } = volgende(deckState, MOTIVATIE.length);
  const msg = MOTIVATIE[idx];
  let title, body;
  if (type === 'r') {
    title = pick(TITELS_HERINNERING);
    const wat = ev.day.label ? `${ev.day.label} om ${ev.day.time}` : `Training om ${ev.day.time}`;
    body = `${wat}. ${msg}`;
  } else if (type === 'p') {
    title = pick(TITELS_VOOR);
    const wat = ev.day.label ? `${ev.day.label} om ${ev.day.time}` : `Om ${ev.day.time}`;
    body = `${wat}. ${msg}`;
  } else {
    title = 'Testmelding van IJzer ✅';
    body = `Meldingen werken. Zo klinkt een motivatiebericht: ${msg}`;
  }
  return { payload: { title, body, tag: `ijzer-${type}`, url: '/?motivatie=' + idx, msgIdx: idx }, deck: state };
}

// Loopt alle aangemelde apparaten langs en stuurt wat er aan de beurt is.
export async function tick(env, now) {
  const results = await listDevices(env);
  if (!results.length) return [];
  const v = vapid(env);
  const sentLog = [];
  for (const device of results) {
    try {
      const ev = dueEvent(device, now);
      if (!ev) continue;
      const { payload, deck } = buildPayload(ev.type, device, ev);
      const res = await sendPush(device, payload, v);
      const { id, ...rest } = device;
      if (res.gone) {
        await putDevice(env, id, { ...rest, endpoint: null });
        continue;
      }
      if (res.status >= 300) {
        // Niet als verstuurd markeren: de volgende tick (binnen het venster) probeert het opnieuw.
        console.warn('push mislukt', res.status);
        continue;
      }
      const sent = { ...(rest.sent || {}) };
      for (const k of ev.keys) sent[k] = ev.date;
      await putDevice(env, id, { ...rest, sent, deck, fails: 0 });
      sentLog.push({ type: ev.type, title: payload.title, body: payload.body });
    } catch (err) {
      console.error('fout bij apparaat', err);
    }
  }
  return sentLog;
}

