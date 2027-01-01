'use strict';
// node --test tools/*.test.js
const test = require('node:test'), assert = require('node:assert'), { Net, naarDoel, langsRood } = require('../lib/route'), { Gids } = require('../lib/gids');
// Een raster van 4 bij 4 kruisingen, 400 m uit elkaar. Knooppunten kijken noord (0) of west (pi/2).
const W = Math.PI / 2, knopen = [], wegen = [], kruispunten = [], id = (...a) => a.join('_');
const kanten = [[0, 10, 0, -1], [10, 0, -1, 0], [0, -10, 0, 1], [-10, 0, 1, 0]]; // zuid, oost, noord, west
const paden = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (i !== j) paden.push([i, j, 20, [kanten[i].slice(0, 2), [0, 0], kanten[j].slice(0, 2)]]);
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
  const x = i * 400, z = j * 400;
  knopen.push([id('z', i, j), x, z + 10, 0], [id('o', i, j), x + 10, z, W], [id('n', i, j), x, z - 10, 0], [id('w', i, j), x - 10, z, W]);
  kruispunten.push([id('k', i, j), 'kruis', 2, [id('n', i, j), id('w', i, j), id('z', i, j), id('o', i, j)], 0]); // begint bij kant 2
  if (j < 3) wegen.push([id('v', i, j), id('n', i, j + 1), id('z', i, j), 'twee', 0, 0]);
  if (i < 3) wegen.push([id('h', i, j), id('w', i + 1, j), id('o', i, j), j === 0 ? 'een' : 'twee', 0, 0]);
}
const net = new Net({ knopen, wegen, kruispunten, wegsoorten: { twee: [1, 1, 0], een: [0, 1, 0] }, modellen: { kruis: { kanten, paden, rotonde: false } } });
const rij = (r, snelheid = 15) => { const g = new Gids(r), gezegd = [], engels = []; let u; for (let s = r.begin; s <= r.eind; s += 3) { let i = 1; while (r.s[i] < s) i++; const t = (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1]), a = r.lijn[i - 1], b = r.lijn[i]; u = g.stap({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, koers: Math.atan2(a[0] - b[0], a[1] - b[1]), snelheid }); if (u.zeg) gezegd.push(u.zeg.nl), engels.push(u.zeg.en); assert.ok(!u.weg); } return [gezegd, u, engels]; };

test('route: bochten kloppen en worden op tijd in het Nederlands gezegd', () => {
  const r = naarDoel(net, { x: 0, z: 1000, koers: 0 }, { x: 600, z: 800 }); // naar het noorden, dan rechts
  assert.deepEqual(r.acties.map(a => a.soort), ['rechts']);
  assert.ok(Math.abs(r.eind - r.begin - 800) < 15, 'lengte ' + (r.eind - r.begin));
  const [g, u, en] = rij(r); assert.match(en[0], /^In (150|200) metres, turn right\.$/); assert.deepEqual(en.slice(1), ['Turn right.', 'You have arrived.']); assert.match(g[0], /^Over (150|200) meter rechtsaf\.$/); assert.equal(g[1], 'Ga hier rechtsaf.'); assert.equal(g[2], 'Je bent er.'); assert.ok(u.klaar);
  assert.deepEqual(naarDoel(net, { x: 400, z: 1000, koers: 0 }, { x: 200, z: 800 }).acties.map(a => a.soort), ['links']);
});
test('route: eenrichtingsweg alleen de goede kant op', () => {
  const heen = naarDoel(net, { x: 400, z: 200, koers: 0 }, { x: 200, z: 0 }), terug = naarDoel(net, { x: 0, z: 600, koers: 0 }, { x: 200, z: 0 });
  const dood = naarDoel(net, { x: 0, z: 200, koers: 0 }, { x: 200, z: 0 }); assert.ok(dood.acties.some(a => a.soort === 'keren'), 'doodlopend: keren');
  assert.ok(heen.eind - heen.begin < 450); assert.ok(terug.eind - terug.begin > 900, 'moet omrijden');
});
test('route: wie niet op de route rijdt, krijgt dat te horen', () => {
  const g = new Gids(naarDoel(net, { x: 0, z: 1000, koers: 0 }, { x: 600, z: 800 })); let u;
  for (let i = 0; i < 20; i++) u = g.stap({ x: 0, z: 700 - i * 3, koers: 0, snelheid: 15 }); assert.ok(u.weg);
});
test('langs rood: pakt alle gemiste wegen mee zonder onnodig rond te rijden', () => {
  const mis = new Set(['v_1_1', 'h_1_2', 'v_2_2']), r = langsRood(net, { x: 0, z: 1000, koers: 0 }, d => mis.has(net.nrs[d]), 1e5);
  for (const m of mis) assert.ok(r.delen.some(d => net.nrs[d] === m), m); assert.ok(r.eind < 4000, 'lengte ' + r.eind);
  const snel = naarDoel(net, { x: 0, z: 1000, koers: 0 }, { x: 0, z: 200 }), om = naarDoel(net, { x: 0, z: 1000, koers: 0 }, { x: 0, z: 200 }, { rood: true, gemist: d => ['h_0_2', 'v_1_1', 'h_0_1'].includes(net.nrs[d]) });
  assert.equal(snel.acties.length, 0); assert.ok(om.acties.length >= 2);
});
test('snelweg: doorrijden is stil, de afrit wordt genoemd, en aan het eind mag je keren', () => {
  // a -> b is de snelweg naar het noorden, met een afrit naar rechts (c).
  const n = new Net({ knopen: [['s', 0, 300, 0], ['a', 0, 0, 0], ['b', 0, -60, 0], ['c', 8, -60, -.1], ['t', 0, -400, 0], ['u', 60, -400, -.1]], wegsoorten: { snel: [0, 2, 2], weg: [1, 1, 0] },
    wegen: [['w1', 's', 'a', 'snel', 0, 0], ['w2', 'b', 't', 'snel', 0, 0], ['w3', 'c', 'u', 'weg', 0, 0]], kruispunten: [['k', 'afrit', 0, ['a', 'b', 'c'], 0]],
    modellen: { afrit: { kanten: [[0, 0, 0, -1], [0, -60, 0, -1], [8, -60, 0, -1]], paden: [[0, 1, 60, [[0, 0], [0, -60]]], [0, 2, 61, [[0, 0], [2, -30], [8, -60]]]], rotonde: false } } });
  const hier = { x: 0, z: 200, koers: 0 };
  assert.deepEqual(naarDoel(n, hier, { x: 0, z: -300 }).acties, []);
  assert.deepEqual(naarDoel(n, hier, { x: 40, z: -290 }).acties.map(a => a.soort), ['rechts aanhouden']);
  const terug = naarDoel(n, { x: 50, z: -340, koers: 0 }, { x: 25, z: -200 }); assert.deepEqual(terug.acties.map(a => a.soort), ['keren']);
});

const { Dash } = require('../lib/dash'), { ontleed, GROOTTE } = require('../lib/telemetrie');
const ruwNet = { knopen, wegen: wegen.map((w, i) => [String(i + 1), ...w.slice(1)]), kruispunten: kruispunten.map((k, i) => [String(i + 1001), ...k.slice(1)]), wegsoorten: { twee: [1, 1, 0], een: [0, 1, 0] }, modellen: { kruis: { kanten, paden, rotonde: false } } };
test('dash: route, stem, gereden wegen tellen meteen mee, en verkeerd rijden geeft een nieuwe route', () => {
  const uit = [], d = new Dash({ net: () => ruwNet, stuur: m => uit.push(m), index: n => Number(n) }), soort = t => uit.filter(m => m.t === t);
  d.opdracht({ t: 'rondje' }); assert.equal(soort('fout').length, 1, 'zonder truck geen route');
  d.ontdekt(new Set()); let nu = 1e6; const t = (x, z, koers, o) => d.truck({ x, z, koers, snelheid: 15, max: 22.2, brandstof: 300, tank: 600, pauze: false, ...o }, nu += 200);
  t(0, 1000, 0); assert.equal(soort('pos').at(-1).v, 54); assert.equal(soort('gehad')[0].i.length, 1);
  d.opdracht({ t: 'naar', x: 600, z: 800 }, nu); assert.equal(soort('route').length, 1);
  for (let z = 1000; z > 820; z -= 3) t(0, z, 0); assert.ok(soort('zeg').some(m => m.tekst.nl === 'Ga hier rechtsaf.'));
  for (let z = 820; z > 560; z -= 3) t(0, z, 0); assert.ok(soort('zeg').some(m => m.tekst.nl === 'Ik pas de route aan.')); assert.equal(soort('route').length, 2);
  const n = uit.length; t(0, 560, 0, { pauze: true }); assert.equal(uit.length, n + 1, 'tijdens pauze alleen de plek');
  d.opdracht({ t: 'stop' }); assert.equal(soort('route').at(-1).lijn, null); d.opdracht({ t: 'naar', x: 'boef' }); d.truck(null); assert.equal(uit.at(-1).t, 'geen');
});
test('telemetrie: leest de juiste plekken en negeert een leeg geheugen', () => {
  const b = Buffer.alloc(GROOTTE); assert.equal(ontleed(b), null); b[0] = 1; b.writeFloatLE(20, 948); b.writeFloatLE(25, 1068); b.writeFloatLE(310, 1000); b.writeFloatLE(800, 704); b.writeDoubleLE(-39000.5, 2200); b.writeDoubleLE(-12000, 2216); b.writeDoubleLE(.25, 2224);
  const t = ontleed(b); assert.deepEqual([t.x, t.z, t.snelheid, t.max, t.brandstof, t.tank, t.pauze], [-39000.5, -12000, 20, 25, 310, 800, false]); assert.ok(Math.abs(t.koers - Math.PI / 2) < 1e-9);
});
test('langsrijden telt mee: geen omweg voor een zijstraat, tenzij die eerder niet meetelde', () => {
  const zij = net.nrs.indexOf('k_1_2'), gem = d => d === zij, hier = { x: 0, z: 1000, koers: 0 }; // kruising op 400 m van de weg
  const r = langsRood(net, hier, gem, 1e5), h = langsRood(net, hier, gem, 1e5, d => d === zij);
  assert.ok(!r.delen.includes(zij)); assert.ok(h.delen.includes(zij)); assert.ok(r.eind < h.eind);
  const d = new Dash({ net: () => ruwNet, stuur() {}, index: Number }), t = (x, z, nu) => d.truck({ x, z, koers: 0, snelheid: 15, max: 22, brandstof: 1, tank: 2, pauze: false }, nu);
  d.ontdekt(new Set(), 1000); t(0, 900, 10000); const n = d.gedacht.size; assert.ok(n > 1);
  d.ontdekt(new Set(), 9000); assert.equal(d.gedacht.size, n, 'een oudere save verandert niets'); assert.ok(!d.gemist([...d.gedacht.keys()][0]));
  d.ontdekt(new Set(), 20000); assert.equal(d.hard.size, n); assert.ok(d.gemist([...d.hard][0]), 'weer rood, want het telde niet');
});
