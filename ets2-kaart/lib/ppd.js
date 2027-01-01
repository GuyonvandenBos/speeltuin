'use strict';
// Leest een kruispuntbeschrijving (.ppd): vanaf welke kant je naar welke kant mag, hoe lang dat is en langs welke punten.
// Zo tekent het spel een kruispunt op zijn kaart: punten met buren, en per punt het aantal rijstroken of een vlak.
// Uitvoer: lijnen [rijstroken, x, z, x, z, ...] en vlakken [-kleur, x, z, ...] (1 terrein, 2 gebouw, 3 anders).
const STROKEN = { 0: 1, 1: 2, 2: 4, 3: 6, 4: 8, 5: 5, 6: 7, 8: 3 }, r1 = v => Math.round(v * 10) / 10;
function tekening(P, paden) {
  const uit = [], type = p => p.soort >>> 8 & 15, buren = i => [...new Set(P[i].buren.filter(j => j >= 0 && j < P.length && j !== i))], gehad = new Set();
  P.forEach((p, i) => { // vlakken: rond de rand lopen tot we terug zijn
    if (type(p) !== 13 || gehad.has(i)) return;
    const rand = [i]; gehad.add(i); for (let k = i, v; (v = buren(k).find(j => type(P[j]) === 13 && !gehad.has(j))) !== undefined; k = v) { gehad.add(v); rand.push(v); }
    const kleur = p.soort >>> 16 & 255; if (rand.length > 2) uit.push([-(kleur & 2 ? 1 : kleur & 4 ? 2 : 3), ...rand.flatMap(k => [r1(P[k].x), r1(P[k].z)])]);
  });
  const lijnen = new Map(); P.forEach((p, i) => { for (const j of buren(i)) { const a = STROKEN[type(p)], b = STROKEN[type(P[j])]; if (a && b) lijnen.set(Math.min(i, j) + ' ' + Math.max(i, j), [Math.max(a, b), r1(p.x), r1(p.z), r1(P[j].x), r1(P[j].z)]); } });
  // Zonder getekende lijnen maakt het spel ze zelf uit de rijstroken, dus dat doen wij ook.
  if (lijnen.size) uit.push(...lijnen.values()); else for (const [i, j, , pad] of paden) if (i < j || !paden.some(q => q[0] === j && q[1] === i)) uit.push([paden.some(q => q[0] === j && q[1] === i) ? 2 : 1, ...pad.flat()]);
  return uit;
}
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
  // Per kant de rijstroken van links naar rechts, met de kanten waar je er vandaan kunt komen.
  const stroken = kanten.map(k => k.erin.map(c => {
    const open = [c], al = new Set(open), uit = new Set(); while (open.length) { const x = open.pop(); if (uitgang.has(x)) uit.add(uitgang.get(x)); for (const v of B[x].volgende) if (!al.has(v)) { al.add(v); open.push(v); } }
    const [x, z] = B[c].van, dx = B[c].naar[0] - x, dz = B[c].naar[1] - z, l = Math.hypot(dx, dz) || 1;
    return { plek: ((x - k.plek[0]) * -dz + (z - k.plek[1]) * dx) / l, uit: [...uit] };
  }).sort((a, b) => a.plek - b.plek).map(s => s.uit));
  // Wat je er kunt doen: soort 3 bij de plekken is een pomp, en de trigger hud_parking is een plek om te slapen.
  const plekken = u(20), P = u(64), triggers = u(36), T = u(84); let tank = false, rust = false;
  for (let i = 0; i < plekken && P + i * 36 + 32 <= b.length; i++) if (u(P + i * 36 + 28) === 3) tank = true;
  for (let i = 0; i < triggers && T + i * 48 + 12 <= b.length; i++) if (b.readBigUInt64LE(T + i * 48 + 4) === PARKEREN) rust = true;
  const M = u(80), punten = Array.from({ length: Math.min(u(32), 4000) }, (_, i) => { const o = M + i * 48; return o + 48 > b.length ? null : { soort: u(o), x: b.readFloatLE(o + 8), z: b.readFloatLE(o + 16), buren: Array.from({ length: 6 }, (_, j) => b.readInt32LE(o + 20 + j * 4)) }; }).filter(Boolean);
  return { tank, rust, stroken, tekening: tekening(punten, paden), kanten: kanten.map(k => [...k.plek, ...k.richting]), paden };
}
module.exports = { leesPpd, tekening };
