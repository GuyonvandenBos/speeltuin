// Volledige pushketen tegen `npm run dev` (DEV=1): aanmelden, testmelding, cron op vaste tijden,
// "al getraind", en opruimen van verlopen abonnementen. Een nep-pushdienst ontvangt en ontsleutelt.
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import ece from 'http_ece';

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
const auth = crypto.randomBytes(16);
const received = [];
let nextStatus = 201;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    let plain;
    try { plain = ece.decrypt(body, { version: 'aes128gcm', privateKey: ua, authSecret: auth }); }
    catch { res.writeHead(410); res.end(); return; } // abonnement van een eerdere testrun
    received.push({ headers: req.headers, payload: JSON.parse(plain.toString('utf8')) });
    res.writeHead(nextStatus); res.end();
  });
});
await new Promise((r) => server.listen(9911, '127.0.0.1', r));
const post = async (p, body) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const ok = (m) => console.log('ok ', m);

const secret = crypto.randomBytes(24).toString('base64url');
const days = {}; for (let d = 0; d < 7; d++) days[d] = { on: false, time: '18:00', label: '' };
days[1] = { on: true, time: '18:00', label: 'Push' };
const schedule = { days, remindOn: true, remindAt: '08:00', preOn: true, preMin: 60 };
const subscription = { endpoint: 'http://127.0.0.1:9911/push/abc', keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };

// Validatie
assert.equal((await post('/api/device', { secret: 'kort', tz: 'Europe/Amsterdam', schedule })).status, 400);
assert.equal((await post('/api/device', { secret, tz: 'Mars/Olympus', schedule })).status, 400);
assert.equal((await post('/api/device', { secret, tz: 'Europe/Amsterdam', schedule, subscription: { ...subscription, endpoint: 'https://evil.example.com/x' } })).status, 400);
ok('ongeldige invoer geweigerd');

assert.equal((await post('/api/device', { secret, tz: 'Europe/Amsterdam', schedule, subscription })).ok, true);
// Testmelding
assert.equal((await post('/api/test', { secret })).ok, true);
let m = received.pop();
assert.match(m.headers.authorization, /^vapid t=.+, k=B/);
assert.equal(m.headers['content-encoding'], 'aes128gcm');
assert.match(m.payload.title, /Testmelding/);
ok(`testmelding ontvangen en ontsleuteld: "${m.payload.body.slice(0, 70)}..."`);

// Cron: maandag 14 december 2026, 08:00 Amsterdam = 07:00 UTC.
let r = await post('/api/dev/tick', { now: '2026-12-14T06:55:00Z' });
assert.equal(r.sent.length, 0);
r = await post('/api/dev/tick', { now: '2026-12-14T07:00:00Z' });
assert.equal(r.sent.length, 1);
m = received.pop();
assert.match(m.payload.body, /^Push om 18:00\. /);
assert.equal(m.payload.tag, 'ijzer-r');
ok(`herinnering 08:00: "${m.payload.title}" / "${m.payload.body}"`);
r = await post('/api/dev/tick', { now: '2026-12-14T07:05:00Z' });
assert.equal(r.sent.length, 0, 'niet dubbel');
r = await post('/api/dev/tick', { now: '2026-12-14T16:00:00Z' });
assert.equal(r.sent.length, 1);
const m2 = received.pop();
assert.equal(m2.payload.tag, 'ijzer-p');
assert.notEqual(m2.payload.msgIdx, m.payload.msgIdx, 'ander motivatiebericht');
ok(`motivatie 17:00: "${m2.payload.title}" / "${m2.payload.body}"`);

// Volgende maandag: al getraind vóór de voor-trainingsmelding.
r = await post('/api/dev/tick', { now: '2026-12-21T07:00:00Z' });
assert.equal(r.sent.length, 1); received.pop();
assert.equal((await post('/api/done', { secret, date: '2026-12-21' })).ok, true);
r = await post('/api/dev/tick', { now: '2026-12-21T16:00:00Z' });
assert.equal(r.sent.length, 0);
ok('geen melding meer na "vandaag getraind"');

// Twintig maandagen: geen enkel motivatiebericht dubbel.
const seen = new Set();
for (let i = 0; i < 20; i++) {
  const d = new Date(Date.UTC(2027, 0, 4 + i * 7, 7, 0));
  await post('/api/dev/tick', { now: d.toISOString() });
  await post('/api/dev/tick', { now: new Date(d.getTime() + 9 * 3600e3).toISOString() });
}
for (const x of received.splice(0)) seen.add(x.payload.msgIdx);
assert.equal(seen.size, 40, '40 meldingen, 40 verschillende berichten');
ok('40 meldingen achter elkaar, allemaal een ander motivatiebericht');

// Verlopen abonnement (410): wordt opgeruimd.
nextStatus = 410;
await post('/api/dev/tick', { now: '2027-06-07T06:00:00Z' });
received.pop();
nextStatus = 201;
r = await post('/api/test', { secret });
assert.equal(r.status, 404);
ok('verlopen abonnement opgeruimd');

assert.equal((await post('/api/device/remove', { secret })).ok, true);
server.close();
