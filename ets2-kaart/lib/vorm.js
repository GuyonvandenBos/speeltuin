'use strict';
// Maakt de tekening van de hele kaart: voor elk stuk weg de bocht, en voor elk kruispunt zoals het spel het tekent.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const hoek = a => Math.atan2(Math.sin(a), Math.cos(a)), koers = (dx, dz) => Math.atan2(-dx, -dz);

// Punten van een bocht tussen twee plekken met kijkrichting, zonder punten die niets toevoegen.
function bocht(x, z, y, a, b, c) {
  const l = Math.hypot(a - x, b - z), n = Math.max(1, Math.ceil(l / 12)), p = [], ax = -Math.sin(y) * l, az = -Math.cos(y) * l, bx = -Math.sin(c) * l, bz = -Math.cos(c) * l;
  for (let i = 0; i <= n; i++) { const t = i / n, k = t * t, m = k * t, h1 = 2 * m - 3 * k + 1, h2 = m - 2 * k + t, h3 = 3 * k - 2 * m, h4 = m - k; p.push([h1 * x + h2 * ax + h3 * a + h4 * bx, h1 * z + h2 * az + h3 * b + h4 * bz]); }
  return dun(p, .5);
}
function dun(p, marge) { // Ramer-Douglas-Peucker
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; let ver = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((p[i][0] - a[0]) * dz - (p[i][1] - a[1]) * dx) / l; if (d > ver) { ver = d; k = i; } }
  return ver <= marge ? [a, b] : [...dun(p.slice(0, k + 1), marge).slice(0, -1), ...dun(p.slice(k), marge)];
}
// Zet een kruispunt op zijn plek: geeft een functie die plekken uit de beschrijving omrekent naar de kaart.
function plaats(K, kanten, begin) {
  const P = i => kanten[(i + begin) % K.length]; let ver = 0, best = 1;
  for (let i = 1; i < K.length; i++) { const l = Math.hypot(P(i)[0] - P(0)[0], P(i)[1] - P(0)[1]); if (l > best) { best = l; ver = i; } }
  const draai = ver ? koers(K[ver][0] - K[0][0], K[ver][1] - K[0][1]) - koers(P(ver)[0] - P(0)[0], P(ver)[1] - P(0)[1]) : K[0][2] - koers(P(0)[2], P(0)[3]), c = Math.cos(draai), s = Math.sin(draai), [ox, oz] = P(0);
  const f = ([x, z]) => [K[0][0] + (x - ox) * c + (z - oz) * s, K[0][1] - (x - ox) * s + (z - oz) * c]; f.draai = draai; return f;
}

// Halen: [soort, x, z, x, z, ...]; soort > 0 is een lijn met zoveel rijstroken, soort < 0 een vlak (-1 terrein, -2 gebouw, -3 anders).
function halen(net) {
  const pos = new Map(net.knopen.map(k => [k[0], k.slice(1)])), uit = new Map();
  for (const [uid, a, b, soort, , verborgen] of net.wegen) { if (verborgen) continue; const s = net.wegsoorten[soort] || [1, 1]; uit.set(uid, [[Math.max(1, s[0] + s[1]), ...bocht(...pos.get(a), ...pos.get(b)).flat()]]); }
  for (const [uid, model, begin, knopen, verborgen] of net.kruispunten) {
    const m = net.modellen[model], K = knopen.map(k => pos.get(k)); if (verborgen || !m || m.kanten.length !== K.length) continue;
    const w = plaats(K, m.kanten, begin), zet = h => { const p = []; for (let i = 1; i < h.length; i += 2) p.push(w([h[i], h[i + 1]])); return [h[0], ...(h[0] > 0 ? dun(p, .5) : p).flat()]; };
    // Rotondes zijn mooier langs de rijlijnen zelf dan langs de grove lijnen van de kaart.
    const T = m.tekening || [], t = m.rotonde ? [...T.filter(h => h[0] < 0), ...m.paden.map(q => [1, ...q[3].flat()])] : T;
    if (t.length) uit.set(uid, t.map(zet));
  }
  return uit;
}

// Alles in een compact bestand. Plekken staan in halve meters, als verschil met het vorige punt.
function pak(delen, net, steden) {
  const H = halen(net), n = delen.length, basis = new Int32Array(n * 2), aantal = new Uint16Array(n), kop = [], pt = []; let bx = 0, bz = 0;
  delen.forEach((d, i) => {
    const x = Math.round(d[2] * 2), z = Math.round(d[3] * 2); basis[i * 2] = x - bx; basis[i * 2 + 1] = z - bz; bx = x; bz = z;
    const h = H.get(d[0]) || (d[1] === 3 ? [[2, d[2], d[3], d[4], d[5]]] : []); let goed = 0;
    for (const q of h) { const m = (q.length - 1) / 2; if (m < 2 || m > 255) continue; const t = []; let px = x, pz = z, kan = true; for (let k = 1; k < q.length; k += 2) { const a = Math.round(q[k] * 2), b = Math.round(q[k + 1] * 2); if (Math.abs(a - px) > 32000 || Math.abs(b - pz) > 32000) kan = false; t.push(a - px, b - pz); px = a; pz = b; } if (!kan) continue; kop.push(q[0] & 255, m); for (const v of t) pt.push(v); goed++; }
    aantal[i] = goed;
  });
  const weg = Uint8Array.from(delen, d => d[1] === 3 ? 1 : 0), meta = Buffer.from(JSON.stringify({ n, halen: kop.length / 2, punten: pt.length, steden }));
  const vul = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), buf = a => vul(Buffer.from(a.buffer, a.byteOffset, a.byteLength)), lang = Buffer.alloc(4); lang.writeUInt32LE(meta.length);
  return Buffer.concat([lang, vul(meta), buf(basis), buf(Int16Array.from(pt)), buf(aantal), buf(Uint8Array.from(kop)), buf(weg)]);
}
// Ingepakt (gzip), en bewaard tot het spel verandert.
function tekening(K, cachemap, leesNet, steden) {
  const f = path.join(cachemap, 'tekening.gz'), g = path.join(cachemap, 'tekening.json');
  try { if (JSON.parse(fs.readFileSync(g)).sleutel === K.sleutel) return fs.readFileSync(f); } catch {}
  const b = zlib.gzipSync(pak(K.delen, leesNet(), steden), { level: 7 }); fs.writeFileSync(f, b); fs.writeFileSync(g, JSON.stringify({ sleutel: K.sleutel })); return b;
}
module.exports = { tekening, pak, halen, plaats, bocht, dun, hoek };
