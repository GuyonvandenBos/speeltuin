// Controleert de Web Push-versleuteling en de VAPID-handtekening tegen onafhankelijke code.
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import ece from 'http_ece';
import { encryptPayload, vapidHeader, b64urlToBytes, endpointAllowed } from '../worker/push.js';

// "Browser"-kant: sleutelpaar en auth-geheim zoals een echt abonnement.
const ua = crypto.createECDH('prime256v1');
ua.generateKeys();
const auth = crypto.randomBytes(16);
const p256dh = ua.getPublicKey().toString('base64url');

const tekst = JSON.stringify({ title: 'Trainingsdag 💪', body: 'Gaan. ' + 'x'.repeat(500) });
const body = await encryptPayload(tekst, p256dh, auth.toString('base64url'));
const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
assert.equal(plain.toString('utf8'), tekst);
console.log('ok  versleuteling (aes128gcm) te ontsleutelen door http_ece');

// VAPID: JWT moet te verifiëren zijn met de publieke sleutel.
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = privateKey.export({ format: 'jwk' });
const raw = Buffer.from(b64urlToBytes(publicKey.export({ format: 'jwk' }).x)); // alleen ter controle
assert.equal(raw.length, 32);
const pubRaw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
const h = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', { publicKey: pubRaw, privateJwk: jwk, subject: 'https://example.org' });
const m = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
assert.ok(m, 'header-vorm');
const claims = JSON.parse(Buffer.from(m[2], 'base64url'));
assert.equal(claims.aud, 'https://fcm.googleapis.com');
assert.ok(claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 24 * 3600);
const ok = crypto.verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url'));
assert.ok(ok, 'handtekening geldig');
assert.equal(m[4], pubRaw);
console.log('ok  VAPID-JWT geldig en correct ondertekend');

assert.ok(endpointAllowed('https://fcm.googleapis.com/fcm/send/x'));
assert.ok(endpointAllowed('https://web.push.apple.com/abc'));
assert.ok(endpointAllowed('https://updates.push.services.mozilla.com/wpush/v2/x'));
assert.ok(!endpointAllowed('https://evil.example.com/x'));
assert.ok(!endpointAllowed('http://fcm.googleapis.com/x'));
assert.ok(!endpointAllowed('https://fcm.googleapis.com.evil.com/x'));
console.log('ok  alleen bekende pushdiensten toegestaan');
