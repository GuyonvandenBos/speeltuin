'use strict';
// node --test tools/test-route.js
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
const rij = (r, snelheid = 15) => { const g = new Gids(r), gezegd = []; let u; for (let s = r.begin; s <= r.eind; s += 3) { let i = 1; while (r.s[i] < s) i++; const t = (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1]), a = r.lijn[i - 1], b = r.lijn[i]; u = g.stap({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, koers: Math.atan2(a[0] - b[0], a[1] - b[1]), snelheid }); if (u.zeg) gezegd.push(u.zeg); assert.ok(!u.weg); } return [gezegd, u]; };

test('route: bochten kloppen en worden op tijd in het Nederlands gezegd', () => {
  const r = naarDoel(net, { x: 0, z: 1000, koers: 0 }, { x: 600, z: 800 }); // naar het noorden, dan rechts
  assert.deepEqual(r.acties.map(a => a.soort), ['rechts']);
  assert.ok(Math.abs(r.eind - r.begin - 800) < 15, 'lengte ' + (r.eind - r.begin));
  const [g, u] = rij(r); assert.match(g[0], /^Over (150|200) meter rechtsaf\.$/); assert.equal(g[1], 'Ga hier rechtsaf.'); assert.equal(g[2], 'Je bent er.'); assert.ok(u.klaar);
  assert.deepEqual(naarDoel(net, { x: 400, z: 1000, koers: 0 }, { x: 200, z: 800 }).acties.map(a => a.soort), ['links']);
});
test('route: eenrichtingsweg alleen de goede kant op', () => {
  const heen = naarDoel(net, { x: 400, z: 200, koers: 0 }, { x: 200, z: 0 }), terug = naarDoel(net, { x: 0, z: 600, koers: 0 }, { x: 200, z: 0 });
  const dood = naarDoel(net, { x: 0, z: 200, koers: 0 }, { x: 200, z: 0 }); assert.ok(dood.eerstKeren, 'doodlopend: eerst keren');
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
