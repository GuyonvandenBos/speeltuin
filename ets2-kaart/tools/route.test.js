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
  const t = ontleed(b); assert.deepEqual([t.x, t.z, t.snelheid, t.max, t.brandstof, t.tank, t.pauze, t.lading], [-39000.5, -12000, 20, 25, 310, 800, false, null]); b.write('calais', 2684); b.write('Calais', 2748); b.write('posped', 2812); b.write('Posped', 2876); b.write('Kaas', 2620); b[1564] = 1; assert.deepEqual([ontleed(b).lading.naar.bedrijf, ontleed(b).lading.wat, ontleed(b).lading.geladen], ['Posped', 'Kaas', true]); assert.ok(Math.abs(t.koers - Math.PI / 2) < 1e-9);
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
test('lading: route start vanzelf, tot de ingang van het bedrijf, en met de boot naar de overkant', () => {
  const ver = (k, x) => k.map(q => [q[0] + 'B', q[1] + x, q[2], q[3]]), B = s => s + 'B', U = s => '7700' + s, uit = [], zegt = () => uit.filter(m => m.t === 'zeg').map(m => m.tekst.nl);
  const n = { ...ruwNet, knopen: [...knopen, ...ver(knopen, 9000), ['hA', 1300, 410, W], ['hB', 8900, 410, W], ['firma', 9000, -100, 0]],
    wegen: [...ruwNet.wegen, ...ruwNet.wegen.map(w => [U(w[0]), B(w[1]), B(w[2]), ...w.slice(3)]), ['501', 'hA', 'o_3_1', 'twee', 0, 0], ['502', 'w_0_1B', 'hB', 'twee', 0, 0], ['503', 'n_0_0B', 'firma', 'twee', 0, 0]],
    kruispunten: [...ruwNet.kruispunten, ...ruwNet.kruispunten.map(k => [U(k[0]), k[1], k[2], k[3].map(B), 0]), ['601', 'x', 0, ['hA'], 0], ['602', 'x', 0, ['hB'], 0], ['603', 'x', 0, ['firma'], 0]],
    havens: [['aa', 'Dover', '601', 1350, 410], ['bb', 'Calais', '602', 8850, 410]], boten: [['aa bb', 90]], bedrijven: [['calais', 'posped', '603', 9000, -140]] };
  const d = new Dash({ net: () => n, stuur: m => uit.push(m), index: () => 1 }); d.ontdekt(new Set()); let nu = 1e6;
  const lading = { wat: 'Kaas', geladen: true, naar: { stadId: 'calais', stad: 'Calais', bedrijfId: 'posped', bedrijf: 'Posped' }, van: { stadId: 'x', stad: 'X', bedrijfId: 'y', bedrijf: 'Y' } }, t = (x, z, o = {}) => d.truck({ x, z, koers: 0, snelheid: 15, max: 22, brandstof: 1, tank: 2, pauze: false, lading, ...o }, nu += 200);
  t(0, 1000); assert.equal(zegt()[0], 'Je lading gaat naar Posped in Calais.'); const r = d.gids.r, boot = r.acties.find(a => a.soort === 'boot');
  assert.equal(boot.naar, 'Calais'); assert.ok(r.eind < 4500, 'de overtocht telt niet mee: ' + r.eind); assert.deepEqual(r.lijn.at(-1).map(Math.round), [9000, -100]);
  const rood = langsRood(d.net, { x: 0, z: 1000, koers: 0 }, k => String(d.net.nrs[k]).startsWith('7700'), 1e5); assert.equal(rood, null, 'een rondje gaat niet vanzelf met de boot');
  t(8900, 600, {}); nu += 6000; t(9000, 600); assert.ok(!d.gids.r.acties.some(a => a.soort === 'boot'), 'na de boot een nieuwe route');
  t(9000, 590, { lading: null }); assert.equal(d.gids, null); assert.equal(uit.filter(m => m.t === 'lading').at(-1).l, null);
  d.opdracht({ t: 'rondje' }, nu); const aantal = uit.filter(m => m.t === 'route').length; t(9000, 580); assert.equal(uit.filter(m => m.t === 'route').length, aantal, 'een lopend rondje gaat voor'); assert.ok(d.lading);
});
test('terrein: stil zolang je er rondrijdt, daarna de goede kant op, en een keer herberekenen als je verkeerd gaat', () => {
  const uit = [], n = { ...ruwNet, bedrijven: [['hier', 'posped', 'geen', 60, 1000]] }, d = new Dash({ net: () => n, stuur: m => uit.push(m), index: () => 1 }), soort = t => uit.filter(m => m.t === t); d.ontdekt(new Set()); let nu = 1e6;
  const t = (x, z, koers) => d.truck({ x, z, koers, snelheid: 6, max: 22, brandstof: 1, tank: 2, pauze: false, lading: null }, nu += 200);
  t(60, 1000, 2); d.opdracht({ t: 'naar', x: 200, z: 1200 }, nu); // de bestemming ligt zuidelijk; vanaf het terrein mag dat meteen
  const r = d.gids.r; assert.ok(r.eind - r.begin < 420, 'zonder omweg: ' + (r.eind - r.begin)); assert.ok(!r.eerstKeren);
  const zinnen = soort('zeg').length; for (let i = 0; i < 400; i++) t(60 + 25 * Math.cos(i / 20), 1000 + 25 * Math.sin(i / 20), i / 20); // 80 seconden rondjes
  assert.equal(soort('route').length, 1); assert.equal(soort('zeg').length, zinnen); assert.ok(soort('gids').at(-1).terrein);
  for (let i = 0; i < 60; i++) t(0, 1000 - i * 3, 0); // toch naar het noorden
  assert.equal(soort('route').length, 2); assert.equal(soort('zeg').filter(m => m.tekst.nl === 'Ik pas de route aan.').length, 1);
});
test('tussenstop: dichtstbijzijnde over de weg, en daarna vanzelf verder', () => {
  const uit = [], n = { ...ruwNet, knopen: [...knopen, ['pomp', -60, 800, W], ['bed', 1260, 800, W]], wegen: [...ruwNet.wegen, ['701', 'w_0_2', 'pomp', 'twee', 0, 0], ['702', 'bed', 'o_3_2', 'twee', 0, 0]], kruispunten: [...ruwNet.kruispunten, ['801', 'x', 0, ['pomp'], 0], ['802', 'x', 0, ['bed'], 0]], plaatsen: [[true, true, '801', -60, 800], [false, true, '802', 1260, 800]] };
  const d = new Dash({ net: () => n, stuur: m => uit.push(m), index: () => 1 }), soort = t => uit.filter(m => m.t === t), zin = () => soort('zeg').map(m => m.tekst.nl); d.ontdekt(new Set()); let nu = 1e6;
  const t = (x, z, koers) => d.truck({ x, z, koers, snelheid: 12, max: 22, brandstof: 1, tank: 2, pauze: false, lading: null }, nu += 200);
  t(0, 1000, 0); d.opdracht({ t: 'buurt' }); const l = soort('buurt')[0].l; assert.deepEqual(l.map(x => [x.i, x.tank, x.rust]), [[0, true, true], [1, false, true]]); assert.ok(l[0].af < 400 && l[1].af > 1100, JSON.stringify(l));
  t(-40, 800, W); d.opdracht({ t: 'buurt' }); assert.equal(soort('buurt')[1].l.length, 2, 'ook vanaf een terrein'); t(0, 1000, 0);
  d.opdracht({ t: 'naar', x: 600, z: 400 }, nu); d.opdracht({ t: 'plaats', i: 0 }, nu); assert.equal(soort('route').at(-1).tussen, 'tank'); assert.equal(d.gids.r.acties[0].soort, 'links');
  for (let z = 1000; z > 812; z -= 2.4) t(0, z, 0); for (let x = -10; x > -58; x -= 2.4) t(x, 800, W); assert.ok(zin().includes('Hier kun je tanken.'), zin().join()); assert.equal(d.doel, null);
  for (let i = 0; i < 30; i++) t(-60, 800, i); assert.equal(d.doel, null, 'nog aan het tanken');
  for (let x = -10; x < 0; x += 2.4) t(x, 800, -W); for (let z = 790; z > 590; z -= 2.4) t(0, z, 0); assert.ok(zin().includes('We gaan weer verder.')); assert.deepEqual([d.doel.x, d.doel.z], [600, 400]);
  d.opdracht({ t: 'plaats', i: 99 }, nu); assert.equal(d.doel.x, 600); d.opdracht({ t: 'stop' }, nu); assert.equal(d.verder, null);
});
test('tekening: bochten, kruispunten en terreinen komen heel aan op de telefoon', () => {
  const { pak, bocht } = require('../lib/vorm'), { tekening } = require('../lib/ppd'), vm = require('vm'), fs = require('fs'), path = require('path');
  const P = (soort, x, z, ...buren) => ({ soort, x, z, buren: [...buren, -1, -1] }), vlak = 0x20d00, weg = 0x100;
  const T = tekening([P(weg, 0, 0, 1), P(weg, 0, -20, 0), P(vlak, 0, 0, 3, 5), P(vlak, 10, 0, 2, 4), P(vlak, 10, 10, 3, 5), P(vlak, 0, 10, 4, 2)], []);
  assert.deepEqual(T.find(h => h[0] === -1), [-1, 0, 0, 10, 0, 10, 10, 0, 10]); assert.deepEqual(T.find(h => h[0] === 2), [2, 0, -20, 0, 0]);
  assert.ok(bocht(0, 0, 0, -50, -50, W).length > 3, 'een bocht is geen rechte lijn'); assert.equal(bocht(0, 0, 0, 0, -90, 0).length, 2);
  // kruispunt een kwartslag gedraaid: de weg van 20 m naar het noorden wijst dan naar het westen
  const net = { knopen: [['a', 100, 100, W], ['b', 80, 100, W], ['c', 100, 300, 0]], wegen: [['1', 'c', 'a', 'twee', 0, 0]], kruispunten: [['2', 'm', 0, ['a', 'b'], 0]], wegsoorten: { twee: [1, 1, 0] }, modellen: { m: { kanten: [[0, 0, 0, -1], [0, -20, 0, -1]], paden: [], tekening: T } } };
  const b = pak([['1', 3, 100, 300, 100, 100], ['2', 4, 90, 100, 90, 100]], net, [['Stad', 1, 2, 1]]), paden = []; class Path2D { constructor() { this.p = []; paden.push(this); } moveTo(x, z) { this.p.push('M', x, z); } lineTo(x, z) { this.p.push(x, z); } closePath() { this.p.push('Z'); } }
  const c = vm.createContext({ Path2D, TextDecoder, DataView, Math, console }); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'brug', 'public', 'tekening.js'), 'utf8') + ';this.T = Tekening', c); const k = new c.T(new Uint8Array(b));
  assert.deepEqual([k.n, k.steden[0][0]], [2, 'Stad']); k.zet(1, 2); const v = [...k.vakken.values()], r = k.paden(v.find(q => q.l.includes(1)), false);
  assert.deepEqual([...r[2].weg[1].p], ['M', 80, 100, 100, 100]); assert.deepEqual([...r[2].vlak[0].p], ['M', 100, 100, 100, 90, 110, 90, 110, 100, 'Z']);
});
test('rijstrookhulp: de goede stroken lichten op, ook als je gewoon rechtdoor moet', () => {
  // Snelweg naar het noorden met drie stroken; alleen de rechter leidt naar de afrit, en daar kun je ook rechtdoor.
  const n = new Net({ knopen: [['s', 0, 600, 0], ['a', 0, 0, 0], ['b', 0, -60, 0], ['c', 8, -60, -.1], ['t', 0, -400, 0], ['u', 60, -400, -.1]], wegsoorten: { snel: [0, 3, 2], weg: [1, 1, 0] },
    wegen: [['w1', 's', 'a', 'snel', 0, 0], ['w2', 'b', 't', 'snel', 0, 0], ['w3', 'c', 'u', 'weg', 0, 0]], kruispunten: [['k', 'afrit', 0, ['a', 'b', 'c'], 0]],
    modellen: { afrit: { stroken: [[[1], [1], [1, 2]], [], []], kanten: [[0, 0, 0, -1], [0, -60, 0, -1], [8, -60, 0, -1]], paden: [[0, 1, 60, [[0, 0], [0, -60]]], [0, 2, 61, [[0, 0], [2, -30], [8, -60]]]], rotonde: false } } });
  const hier = { x: 0, z: 550, koers: 0 }, af = naarDoel(n, hier, { x: 40, z: -290 }); assert.deepEqual(af.stroken[0].l, [[0, ['d']], [0, ['d']], [1, ['sr', 'd']]]);
  assert.deepEqual(naarDoel(n, hier, { x: 0, z: -300 }).stroken, [], 'rechtdoor mag elke strook');
  const g = new Gids(af), s = z => g.stap({ x: 0, z, koers: 0, snelheid: 20 }); assert.equal(s(500).stroken, null, 'nog te ver'); assert.equal(s(300).stroken.length, 3); let u; for (let z = 280; z > -40; z -= 15) u = s(z); assert.equal(u.stroken, null, 'voorbij');
});
test('rijstroken uit een kruispuntbestand: van links naar rechts, met alle uitgangen', () => {
  const { leesPpd } = require('../lib/ppd'), b = Buffer.alloc(96 + 3 * 104 + 3 * 132), K = 96, C = 96 + 3 * 104, v3 = (o, x, z) => { b.writeFloatLE(x, o); b.writeFloatLE(z, o + 8); };
  b.writeUInt32LE(25, 0); b.writeUInt32LE(3, 4); b.writeUInt32LE(3, 8); b.writeUInt32LE(K, 48); b.writeUInt32LE(C, 52); for (const o of [64, 80, 84]) b.writeUInt32LE(C, o);
  for (let i = 0; i < 3; i++) { for (let k = 0; k < 16; k++) b.writeInt32LE(-1, K + i * 104 + 40 + k * 4); v3(K + i * 104 + 16, i === 2 ? 20 : 0, i ? -40 : 0); v3(K + i * 104 + 28, 0, -1); }
  b.writeInt32LE(0, K + 40); b.writeInt32LE(1, K + 44); b.writeInt32LE(0, K + 104 + 72); b.writeInt32LE(2, K + 208 + 72); // strook 0 rechts, strook 1 links
  [[2, 0, 2, -40], [-2, 0, -2, -20], [-2, -20, 20, -40]].forEach(([x, z, x2, z2], i) => { const o = C + i * 132; v3(o + 16, x, z); v3(o + 28, x2, z2); b.writeFloatLE(40, o + 72); for (let k = 0; k < 8; k++) b.writeInt32LE(-1, o + 76 + k * 4); });
  b.writeInt32LE(2, C + 132 + 76); assert.deepEqual(leesPpd(b).stroken, [[[2], [1]], [], []]);
});
test('rotonde: hoek van de afslag en de rijkant, in Engeland links', () => {
  const maak = (x, z) => { const paden = []; for (const [j, l] of [[1, 30], [2, 50], [3, 70]]) paden.push([0, j, l, [kanten[2].slice(0, 2).map(v => -v), [0, 0], kanten[j === 1 ? 1 : j === 2 ? 2 : 3].slice(0, 2)]]);
    return new Net({ knopen: [['z', x, z + 10, 0], ['o', x + 10, z, W], ['n', x, z - 10, 0], ['w', x - 10, z, W], ['s', x, z + 300, 0], ['oo', x + 300, z, W], ['nn', x, z - 300, 0], ['ww', x - 300, z, W]], wegsoorten: { twee: [1, 1, 0] },
      wegen: [['1', 's', 'z', 'twee', 0, 0], ['2', 'oo', 'o', 'twee', 0, 0], ['3', 'n', 'nn', 'twee', 0, 0], ['4', 'w', 'ww', 'twee', 0, 0]], kruispunten: [['5', 'r', 0, ['z', 'o', 'n', 'w'], 0]], modellen: { r: { kanten, paden, rotonde: true } } }); };
  const a = (x, z, dx, dz) => naarDoel(maak(x, z), { x, z: z + 200, koers: 0 }, { x: x + dx, z: z + dz }).acties[0];
  assert.deepEqual(a(0, 0, 200, 0), { soort: 'rotonde', afslag: 1, hoek: -90, links: false, bij: 290 }); assert.deepEqual([a(0, 0, -200, 0).hoek, a(0, 0, -200, 0).afslag], [90, 3]); assert.equal(a(-45000, -20000, 200, 0).links, true);
});
