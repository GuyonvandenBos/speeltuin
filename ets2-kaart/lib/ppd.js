'use strict';
// Leest een kruispuntbeschrijving (.ppd): vanaf welke kant je naar welke kant mag, hoe lang dat is en langs welke punten.
const PARKEREN = [...'hud_parking'].reduceRight((v, c) => v * 38n + BigInt('\x000123456789abcdefghijklmnopqrstuvwxyz_'.indexOf(c)), 0n);
function leesPpd(b) {
  const u = o => b.readUInt32LE(o), v = u(0);
  if (v < 24 || v > 30) return null;
  const aantal = u(4), bochten = u(8), K = u(48), C = u(52), v3 = o => [b.readFloatLE(o), b.readFloatLE(o + 8)];
  if (aantal > 32 || K + aantal * 104 > b.length || C + bochten * 132 > b.length) return null;
  const kanten = Array.from({ length: aantal }, (_, i) => {
    const o = K + i * 104, lanen = p => Array.from({ length: 8 }, (_, k) => b.readInt32LE(p + k * 4)).filter(x => x >= 0 && x < bochten);
    return { plek: v3(o + 16), richting: v3(o + 28), erin: lanen(o + 40), eruit: lanen(o + 72) };
  });
  const bocht = i => { const o = C + i * 132; return { van: v3(o + 16), naar: v3(o + 28), lengte: b.readFloatLE(o + 72), volgende: Array.from({ length: 4 }, (_, k) => b.readInt32LE(o + 76 + k * 4)).filter(x => x >= 0 && x < bochten) }; };
  const B = Array.from({ length: bochten }, (_, i) => bocht(i)), uitgang = new Map();
  kanten.forEach((k, j) => k.eruit.forEach(c => uitgang.set(c, j)));
  const paden = [];
  kanten.forEach((k, i) => {
    // Kortste weg door de bochten heen, vanaf elke rijstrook aan deze kant.
    const af = new Map(), via = new Map(), rij = k.erin.map(c => { af.set(c, B[c].lengte); return c; }), best = new Map();
    while (rij.length) {
      rij.sort((x, y) => af.get(y) - af.get(x)); const c = rij.pop();
      const j = uitgang.get(c); if (j !== undefined && !best.has(j)) best.set(j, c);
      for (const n of B[c].volgende) { const d = af.get(c) + B[n].lengte; if (!(af.get(n) <= d)) { af.set(n, d); via.set(n, c); if (!rij.includes(n)) rij.push(n); } }
    }
    for (const [j, c] of best) {
      if (j === i) continue;
      const pad = []; for (let x = c; x !== undefined; x = via.get(x)) pad.unshift(x);
      paden.push([i, j, af.get(c), [B[pad[0]].van, ...pad.map(x => B[x].naar)].map(p => p.map(q => Math.round(q * 10) / 10))]);
    }
  });
  // Wat je er kunt doen: soort 3 bij de plekken is een pomp, en de trigger hud_parking is een plek om te slapen.
  const plekken = u(20), P = u(64), triggers = u(36), T = u(84); let tank = false, rust = false;
  for (let i = 0; i < plekken && P + i * 36 + 32 <= b.length; i++) if (u(P + i * 36 + 28) === 3) tank = true;
  for (let i = 0; i < triggers && T + i * 48 + 12 <= b.length; i++) if (b.readBigUInt64LE(T + i * 48 + 4) === PARKEREN) rust = true;
  return { tank, rust, kanten: kanten.map(k => [...k.plek, ...k.richting]), paden };
}
module.exports = { leesPpd };
