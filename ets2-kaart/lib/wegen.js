'use strict';
// Haalt alle wegen, kruispunten en steden uit de kaartbestanden van het spel.
// De sectorbestanden hebben geen openbare beschrijving. Daarom zoeken we de onderdelen aan hun vaste vorm:
// type (u32), nummer (u64), tien grensgetallen (float), vlaggen (u32), zichtafstand (u8).
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { Archief } = require('./scs');

const VERSIE = 4;                                  // ophogen als de uitvoer verandert: dan wordt de cache opnieuw gemaakt
const WEG = 3, KRUISPUNT = 4, STAD = 12;
const VERBORGEN = { [WEG]: 25, [KRUISPUNT]: 17 };  // dit bit betekent: staat niet op de kaart in het spel
const LETTERS = '\0' + '0123456789abcdefghijklmnopqrstuvwxyz_';
const token = v => { let s = ''; for (; v > 0n; v /= 38n) s += LETTERS[Number(v % 38n)]; return s; };
const isSector = k => k.length >= 16 && k.readUInt32LE(0) > 800 && k.readUInt32LE(0) < 2000 && k.readUInt32LE(4) === 0x00750461 && k.readUInt32LE(8) === 0;

function grenzen(b, q) {
  const f = [];
  for (let k = 0; k < 10; k++) {
    const v = b.readFloatLE(q + k * 4);
    if (!(Math.abs(v) < 3e5) || (v !== 0 && Math.abs(v) < 1e-6)) return null;
    f.push(v);
  }
  for (let k = 0; k < 5; k++) if (f[k] > f[k + 5]) return null;
  // Getal 4 en 5 zijn de diagonalen: (x + z) / 2 en (x - z) / 2. Die moeten bij x en z passen, anders is het toeval.
  const [x, , z, d, e, x2, , z2, d2, e2] = f, r = 2;
  if (d < (x + z) / 2 - r || d2 > (x2 + z2) / 2 + r || e < (x - z2) / 2 - r || e2 > (x2 - z) / 2 + r) return null;
  if (x2 - x < 0.5 && z2 - z < 0.5) return null; // een echt onderdeel heeft altijd een omvang
  return { x: (x + x2) / 2, z: (z + z2) / 2, vak: [x, z, x2, z2] };
}

function leesSector(b, uit) {
  for (let q = 16; q + 56 <= b.length; q++) {
    const t = b[q];
    if ((t === WEG || t === KRUISPUNT || t === STAD) && !b[q + 1] && !b[q + 2] && !b[q + 3]) {
      const g = grenzen(b, q + 12), nr = b.readBigUInt64LE(q + 4);
      if (g && nr > 0xffffffffn) {
        if (t === STAD) { if (q + 65 <= b.length) { const n = b.readBigUInt64LE(q + 57); if (n > 0n && n < 38n ** 12n) uit.steden.push([token(n), nr, g.x, g.z]); } }
        else uit.delen.set(nr, { t, vlag: b.readUInt32LE(q + 52), ...g });
      }
    }
    // Knooppunt: nummer (u64), plek (3x i32, 1/256 m), draaiing (4x float, lengte 1), vorige en volgende onderdeel (u64).
    if ((b[q + 35] & 0x7f) > 0x3f) continue;
    const r1 = b.readFloatLE(q + 20), r2 = b.readFloatLE(q + 24), r3 = b.readFloatLE(q + 28), r4 = b.readFloatLE(q + 32);
    const m = r1 * r1 + r2 * r2 + r3 * r3 + r4 * r4;
    if (!(m > 0.9995 && m < 1.0005)) continue;
    const x = b.readInt32LE(q + 8) / 256, y = b.readInt32LE(q + 12) / 256, z = b.readInt32LE(q + 16) / 256;
    if (Math.abs(x) > 2e5 || Math.abs(z) > 2e5 || Math.abs(y) > 3000) continue;
    const vorige = b.readBigUInt64LE(q + 36), volgende = b.readBigUInt64LE(q + 44);
    if (volgende) uit.begin.set(volgende, [x, z]);
    if (vorige) uit.eind.set(vorige, [x, z]);
  }
}

function leesArchief(bestand) {
  const a = new Archief(bestand), uit = { delen: new Map(), begin: new Map(), eind: new Map(), steden: [] };
  for (const b of a.bestanden(isSector)) leesSector(b, uit);
  a.sluit();
  const rij = [];
  for (const [nr, d] of uit.delen) {
    if (d.vlag >>> VERBORGEN[d.t] & 1) continue;
    const s = d.t === WEG && uit.begin.get(nr), e = d.t === WEG && uit.eind.get(nr);
    // Begin en eind horen binnen de grenzen van de weg te liggen. Zo niet, dan was het knooppunt toeval en tekenen we een punt.
    const binnen = ([x, z]) => x > d.vak[0] - 30 && x < d.vak[2] + 30 && z > d.vak[1] - 30 && z < d.vak[3] + 30;
    rij.push(s && e && binnen(s) && binnen(e) ? [nr, d.t, ...s, ...e] : [nr, d.t, d.x, d.z, d.x, d.z]);
  }
  // Een stad ligt op zijn eigen knooppunt; het midden van zijn grenzen kan er ver naast zitten.
  return { delen: rij, steden: uit.steden.map(([id, nr, x, z]) => [id, ...(uit.begin.get(nr) || uit.eind.get(nr) || [x, z])]) };
}

function leesSteden(bestand) {
  const a = new Archief(bestand), uit = {};
  for (const b of a.bestanden(null, 200000)) {
    if (!b.includes('city_data')) continue;
    const t = b.toString('utf8').replace(/^\s*(#|\/\/).*$/gm, '');
    for (const m of t.matchAll(/city_data\s*:\s*\.?city\.([a-z0-9_]+)\s*\{([^}]*)/g)) {
      const naam = /\bcity_name\s*:\s*"([^"]*)"/.exec(m[2]), land = /\bcountry\s*:\s*"?([a-z0-9_]+)/.exec(m[2]);
      if (naam && land) uit[m[1]] = { naam: naam[1], land: land[1] };
    }
  }
  a.sluit();
  return uit;
}

if (!isMainThread && workerData?.taak) parentPort.postMessage(workerData.taak === 'kaart' ? leesArchief(workerData.bestand) : leesSteden(workerData.bestand));
const werk = (taak, bestand) => new Promise((ok, fout) => {
  const w = new Worker(__filename, { workerData: { taak, bestand } });
  w.once('message', ok); w.once('error', fout);
  w.once('exit', c => c && fout(new Error('lezen van ' + path.basename(bestand) + ' stopte onverwacht')));
});
// Een paar tegelijk, zodat het spel nog ruimte heeft als het draait.
async function samen(taken, tegelijk) {
  const uit = Array(taken.length); let i = 0;
  await Promise.all(Array.from({ length: tegelijk }, async () => { while (i < taken.length) { const k = i++; uit[k] = await taken[k](); } }));
  return uit;
}

function kaartArchieven(map) {
  return fs.readdirSync(map).filter(f => /^(base_map|dlc_\w+)\.scs$/.test(f)).sort((a, b) => (b === 'base_map.scs') - (a === 'base_map.scs') || a.localeCompare(b))
    .map(f => path.join(map, f)).filter(f => { try { const a = new Archief(f), h = a.heeft('map/europe'); a.sluit(); return h; } catch { return false; } });
}

async function kaart(map, cachemap, meld = () => {}) {
  const archieven = kaartArchieven(map);
  if (!archieven.length) throw new Error('Geen kaartbestanden gevonden in ' + map);
  const def = path.join(map, 'def.scs');
  const sleutel = JSON.stringify([VERSIE, [def, ...archieven].map(f => { const s = fs.statSync(f); return [path.basename(f), s.size, Math.round(s.mtimeMs)]; })]);
  const cache = path.join(cachemap, 'kaart.json.gz');
  try { const c = JSON.parse(zlib.gunzipSync(fs.readFileSync(cache))); if (c.sleutel === sleutel) return c; } catch {}
  let klaar = 0; const totaal = archieven.length * 2 + 1;
  const stap = p => p.then(r => { meld(++klaar, totaal); return r; });
  const r = await samen([...archieven.map(f => () => stap(werk('kaart', f))), ...[def, ...archieven].map(f => () => stap(werk('steden', f)))], 6);
  const delen = new Map(); for (const a of r.slice(0, archieven.length)) for (const d of a.delen) delen.set(d[0], d);
  const defs = Object.assign({}, ...r.slice(archieven.length)), plek = {};
  for (const a of r.slice(0, archieven.length)) for (const [t, x, z] of a.steden) if (defs[t]) (plek[t] ??= []).push([x, z]);
  const gem = (l, k) => l.reduce((s, p) => s + p[k], 0) / l.length;
  const rond = v => Math.round(v * 10) / 10;
  const c = {
    sleutel,
    delen: [...delen.values()].map(d => [String(d[0]), d[1], ...d.slice(2).map(rond)]),
    steden: Object.entries(plek).map(([id, l]) => ({ id, ...defs[id], x: rond(gem(l, 0)), z: rond(gem(l, 1)) })),
  };
  fs.mkdirSync(cachemap, { recursive: true });
  fs.writeFileSync(cache, zlib.gzipSync(JSON.stringify(c)));
  return c;
}
module.exports = { kaart, leesSector, leesSteden, leesArchief, token, WEG, KRUISPUNT, STAD };
