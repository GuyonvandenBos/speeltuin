'use strict';
// node --test tools/*.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { spawn } = require('child_process');
const maak = require('./namaak'), { kaart } = require('../lib/wegen'), { ontdekt, info, getal } = require('../lib/save'), { cityhash } = require('../lib/cityhash'), { naam } = require('../lib/zoek');
const N = k => 0x4f00000000000000n + BigInt(k), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ets2-test-'));
const SPEL = path.join(tmp, 'spel'), SAVES = path.join(tmp, 'profiles'), P = path.join(SAVES, Buffer.from('Vanilla').toString('hex').toUpperCase(), 'save'), CACHE = path.join(tmp, 'cache');
const steden = [['amsterdam', -18274, -11431, 'Amsterdam', 'netherlands'], ['antwerp', -22282, -5950, 'Antwerpen', 'belgium']];
maak.spel(SPEL, [{ wegen: [[N(1), -18000, -11000, -18300, -11400], [N(2), -18300, -11400, -18600, -11000], [N(3), -22000, -6000, -22300, -5600], [N(4), -22300, -5600, -23000, -5600, true]], kruispunten: [[N(5), -18300, -11400], [N(6), -22300, -5600, true]] }], steden);
const gisteren = new Date(Date.now() - 2 * 864e5);
maak.save(path.join(P, 'autosave_1'), [N(1), N(99)], 0.25, gisteren);
maak.save(path.join(P, 'autosave'), [N(1), N(2), N(5), N(99)], 0.5, new Date(Date.now() - 5000));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('kaart: wegen met begin en eind, verborgen delen weg, steden met naam en land', async () => {
  const k = await kaart(SPEL, CACHE);
  assert.deepEqual(k.delen.map(d => BigInt(d[0])).sort(), [N(1), N(2), N(3), N(5)].sort());
  assert.deepEqual(k.delen.find(d => BigInt(d[0]) === N(1)), [String(N(1)), 3, -18000, -11000, -18300, -11400]);
  assert.deepEqual(k.steden.map(s => [s.naam, s.land, s.x, s.z]), [['Amsterdam', 'netherlands', -18274, -11431], ['Antwerpen', 'belgium', -22282, -5950]]);
  const ver = path.join(tmp, 'ver'); maak.spel(ver, [{ wegen: [[N(7), 100, 100, 400, 500, false, 50000]] }], steden);
  assert.deepEqual((await kaart(ver, ver)).delen, [[String(N(7)), 3, 250, 300, 250, 300]], 'een knooppunt ver buiten de weg geeft geen lange lijn');
  assert.deepEqual(await kaart(SPEL, CACHE, () => assert.fail('had uit de cache moeten komen')), k);
});
test('save: ontdekte nummers en officieel percentage', () => {
  assert.deepEqual(ontdekt(path.join(P, 'autosave', 'game.sii')), new Set([N(1), N(2), N(5), N(99)]));
  assert.equal(info(path.join(P, 'autosave', 'info.sii')).deel, 0.5);
  assert.equal(getal('&3e800000'), 0.25);
  assert.equal(naam('56616E696C6C61'), 'Vanilla');
});
test('cityhash: gelijk aan het origineel, voor elke lengtegroep', () => {
  const s = n => Array.from({ length: n }, (_, k) => String.fromCharCode(97 + (n * 7 + k * k * 3) % 26)).join('');
  for (const [n, h] of [[5, '598575299244412004'], [12, '436423261149875765'], [16, '12164287057819589395'], [20, '12966785484964457104'], [40, '1986090130317025720'], [70, '4612568394210413294']]) assert.equal(String(cityhash(s(n))), h);
});
test('server: stand per land, vandaag, bijwerken, en saves blijven onaangeraakt', async () => {
  const poort = 23190, foto = () => fs.readdirSync(P, { recursive: true }).sort().map(f => { const s = fs.statSync(path.join(P, f)); return [f, s.size, s.mtimeMs]; }), voor = foto();
  const s = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), `--poort=${poort}`, `--spel=${SPEL}`, `--saves=${SAVES}`, `--cache=${CACHE}`, '--stil'], { stdio: 'inherit' });
  const haal = (p, headers) => new Promise((ok, fout) => http.get({ host: '127.0.0.1', port: poort, path: p, headers }, r => { const b = []; r.on('data', x => b.push(x)).on('end', () => ok({ code: r.statusCode, tekst: Buffer.concat(b).toString() })); }).on('error', fout));
  try {
    for (let i = 0; ; i++) { try { if (JSON.parse((await haal('/api/start')).tekst).klaar) break; } catch (e) { if (i > 60) throw e; } await new Promise(r => setTimeout(r, 100)); }
    const st = JSON.parse((await haal('/api/stand')).tekst), land = id => st.landen.find(l => l.id === id);
    assert.equal(st.deel, 0.5); assert.equal(st.erbij, 0.25); assert.equal(st.profielen[0].naam, 'Vanilla');
    assert.equal(land('netherlands').gehad, land('netherlands').totaal); assert.equal(land('netherlands').totaal, 1000);
    assert.equal(land('belgium').gehad, 0); assert.equal(land('belgium').totaal, 500);
    assert.deepEqual([...Buffer.from(st.status, 'base64')].sort(), [0, 1, 2, 2]);
    assert.equal((await haal('/')).code, 200);
    assert.equal((await haal('/..%2fserver.js')).code, 404);
    assert.equal((await haal('/', { host: 'boef.example' })).code, 403);
    assert.deepEqual(foto(), voor);
    const nieuw = new Promise((ok, fout) => http.get({ host: '127.0.0.1', port: poort, path: '/api/live?tijd=' + st.tijd }, r => r.on('data', d => String(d).includes('nieuw') && (r.destroy(), ok()))).on('error', fout));
    maak.save(path.join(P, 'autosave'), [N(1), N(2), N(3), N(5)], 0.75, new Date(Date.now() - 2000)); await nieuw;
    const na = JSON.parse((await haal('/api/stand')).tekst);
    assert.equal(na.deel, 0.75); assert.equal(na.landen.find(l => l.id === 'belgium').gehad, 500);
  } finally { s.kill(); }
});
