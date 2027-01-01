'use strict';
// Verbinding met je telefoon via een doorgeefluik op internet. Alles is versleuteld met een sleutel die alleen
// je pc en je telefoon kennen: hij staat in de link achter #, en dat deel stuurt een browser nooit mee.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { webcrypto: C, randomBytes } = require('crypto');
const STUK = 200000;

function instelling(cache) {
  const f = path.join(cache, 'brug.json');
  let i; try { i = JSON.parse(fs.readFileSync(f)); } catch { return null; }
  if (!i.adres || !i.token) return null;
  if (!i.sleutel) { i.sleutel = randomBytes(32).toString('base64url'); fs.writeFileSync(f, JSON.stringify(i, null, 2)); }
  return i;
}
async function kamerVan(sleutel) { return Buffer.from(await C.subtle.digest('SHA-256', Buffer.from('kamer' + sleutel))).toString('hex').slice(0, 32); }

class Brug {
  constructor({ adres, token, sleutel }, { bericht, telefoons }) { Object.assign(this, { adres: adres.replace(/\/$/, ''), token, sleutel, bericht, telefoons }); this.aantal = 0; this.rij = Promise.resolve(); this.wacht = 1000; }
  get link() { return `${this.adres}/#${this.sleutel}`; }
  async start() {
    this.k = await C.subtle.importKey('raw', Buffer.from(this.sleutel, 'base64url'), 'AES-GCM', false, ['encrypt', 'decrypt']);
    this.kamer = await kamerVan(this.sleutel); this.verbind(); return this;
  }
  verbind() {
    if (this.dicht) return;
    const w = this.w = new WebSocket(`${this.adres.replace(/^http/, 'ws')}/kamer/${this.kamer}`, ['ets2', this.token]); w.binaryType = 'arraybuffer';
    w.onopen = () => { this.wacht = 1000; this.klok = setInterval(() => w.readyState === 1 && w.send('ping'), 25000); };
    w.onmessage = async e => {
      if (typeof e.data === 'string') { if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t === 'er') { const meer = m.tel > this.aantal; this.aantal = m.tel; this.telefoons(m.tel, meer); } return; }
      try { const b = new Uint8Array(e.data); this.bericht(JSON.parse(Buffer.from(await C.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, this.k, b.subarray(12))).toString())); } catch {} // niet van ons
    };
    w.onclose = () => { clearInterval(this.klok); if (this.aantal) { this.aantal = 0; this.telefoons(0, false); } if (!this.dicht) setTimeout(() => this.verbind(), this.wacht = Math.min(30000, this.wacht * 2)); };
    w.onerror = () => {};
  }
  // Op volgorde versturen, want versleutelen gaat op de achtergrond.
  ruw(b) { return this.rij = this.rij.then(async () => { if (!this.aantal || this.w.readyState !== 1) return; const iv = randomBytes(12); this.w.send(Buffer.concat([iv, Buffer.from(await C.subtle.encrypt({ name: 'AES-GCM', iv }, this.k, b))])); }).catch(() => {}); }
  stuur(m) { return this.ruw(Buffer.from(JSON.stringify(m))); }
  // Grote dingen ingepakt en in stukken, zodat de live gegevens ertussendoor kunnen.
  async bestand(naam, data, extra = {}, ingepakt = false) {
    const z = ingepakt ? data : zlib.gzipSync(data), van = Math.ceil(z.length / STUK);
    for (let i = 0; i < van; i++) await this.stuur({ t: 'stuk', naam, i, van, ...extra, d: z.subarray(i * STUK, (i + 1) * STUK).toString('base64') });
  }
  stop() { this.dicht = true; this.w?.close(); }
}
module.exports = { Brug, instelling, kamerVan };
