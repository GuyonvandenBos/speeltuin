'use strict';
// Haalt alle wegen, kruispunten en steden uit de kaartbestanden van het spel.
// De sectorbestanden hebben geen openbare beschrijving. Daarom zoeken we de onderdelen aan hun vaste vorm:
// type (u32), nummer (u64), tien grensgetallen (float), vlaggen (u32), zichtafstand (u8).
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { Archief } = require('./scs'), { leesPpd } = require('./ppd');

const VERSIE = 10;                                  // ophogen als de uitvoer verandert: dan wordt de cache opnieuw gemaakt
const WEG = 3, KRUISPUNT = 4, BEDRIJF = 6, STAD = 12, HAVEN = 19;
const VERBORGEN = { [WEG]: 25, [KRUISPUNT]: 17 };  // dit bit betekent: staat niet op de kaart in het spel
const LETTERS = '\0' + '0123456789abcdefghijklmnopqrstuvwxyz_';
const token = v => { let s = ''; for (; v > 0n; v /= 38n) s += LETTERS[Number(v % 38n)]; return s; };
const isSector = k => k.length >= 16 && k.readUInt32LE(0) > 800 && k.readUInt32LE(0) < 2000 && k.readUInt32LE(4) === 0x00750461 && k.readUInt32LE(8) === 0;

function grenzen(b, q, punt = false) {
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
  if (!punt && x2 - x < 0.5 && z2 - z < 0.5) return null; // een echt onderdeel heeft altijd een omvang
  return { x: (x + x2) / 2, z: (z + z2) / 2, vak: [x, z, x2, z2] };
}

// Extra gegevens voor het uitrekenen van routes.
function wegSoort(b, q) {
  return q + 69 <= b.length ? { soort: token(b.readBigUInt64LE(q + 61) % 38n ** 12n), extra: b.readUInt32LE(q + 57) } : {};
}
function kruispunt(b, q) {
  const leeg = {}; if (q + 81 > b.length) return leeg;
  const delen = b.readUInt32LE(q + 73); if (delen > 64) return leeg;
  let p = q + 77 + delen * 8; if (p + 4 > b.length) return leeg;
  const n = b.readUInt32LE(p); p += 4; if (n < 1 || n > 32 || p + n * 8 + 4 > b.length) return leeg;
  const knopen = Array.from({ length: n }, (_, i) => b.readBigUInt64LE(p + i * 8)); p += n * 8;
  const slaven = b.readUInt32LE(p); p += 4 + slaven * 8 + 8;
  if (slaven > 500 || p + 2 > b.length) return leeg;
  return { model: token(b.readBigUInt64LE(q + 57) % 38n ** 12n), knopen, begin: b.readUInt16LE(p) };
}

function leesSector(b, uit) {
  for (let q = 16; q + 56 <= b.length; q++) {
    const t = b[q];
    if ((t === WEG || t === KRUISPUNT || t === STAD || t === BEDRIJF || t === HAVEN) && !b[q + 1] && !b[q + 2] && !b[q + 3]) {
      const punt = t === BEDRIJF || t === HAVEN, g = grenzen(b, q + 12, punt), nr = b.readBigUInt64LE(q + 4), naam = o => { const n = q + o + 8 <= b.length ? b.readBigUInt64LE(q + o) : 0n; return n > 0n && n < 38n ** 12n ? token(n) : null; };
      // Bedrijf: stad, bedrijf en het terrein erbij. Haven: naam en terrein. Wat niet bestaat valt later af.
      if (g && nr > 0xffffffffn && punt && q + 89 <= b.length) {
        if (t === BEDRIJF && naam(57) && naam(73)) uit.bedrijven.push([naam(57), naam(73), b.readBigUInt64LE(q + 65), g.x, g.z]);
        if (t === HAVEN && naam(57)) uit.havens.push([naam(57), b.readBigUInt64LE(q + 65), g.x, g.z]);
      } else
      if (g && nr > 0xffffffffn) {
        if (t === STAD) { if (q + 65 <= b.length) { const n = b.readBigUInt64LE(q + 57); if (n > 0n && n < 38n ** 12n) uit.steden.push([token(n), g.x, g.z, b.readUInt32LE(q + 52) & 1]); } }
        else uit.delen.set(nr, { t, vlag: b.readUInt32LE(q + 52), ...g, ...(t === WEG ? wegSoort(b, q) : kruispunt(b, q)) });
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
    const nr = b.readBigUInt64LE(q); if (nr < 1n << 32n) continue;
    // Kijkrichting van het knooppunt: 0 is noord, tegen de klok in, in radialen.
    uit.knopen.set(nr, [x, z, Math.atan2(2 * (r1 * r3 + r2 * r4), 1 - 2 * (r3 * r3 + r2 * r2))]);
    if (volgende) uit.begin.set(volgende, [x, z, nr]);
    if (vorige) uit.eind.set(vorige, [x, z, nr]);
  }
}

function leesArchief(bestand) {
  const a = new Archief(bestand), uit = { delen: new Map(), begin: new Map(), eind: new Map(), knopen: new Map(), steden: [], bedrijven: [], havens: [] };
  for (const b of a.bestanden(isSector)) leesSector(b, uit);
  a.sluit();
  const rij = [], net = { wegen: [], kruispunten: [], knopen: new Map(), bedrijven: uit.bedrijven, havens: uit.havens }, houd = k => net.knopen.set(k, uit.knopen.get(k));
  for (const [nr, d] of uit.delen) {
    const weg = d.vlag >>> VERBORGEN[d.t] & 1;
    const s = d.t === WEG && uit.begin.get(nr), e = d.t === WEG && uit.eind.get(nr);
    // Begin en eind horen binnen de grenzen van de weg te liggen. Zo niet, dan was het knooppunt toeval en tekenen we een punt.
    const binnen = ([x, z]) => x > d.vak[0] - 30 && x < d.vak[2] + 30 && z > d.vak[1] - 30 && z < d.vak[3] + 30;
    const heel = s && e && binnen(s) && binnen(e);
    if (heel && d.soort) { net.wegen.push([nr, s[2], e[2], d.soort, d.extra, weg]); houd(s[2]); houd(e[2]); }
    if (d.knopen?.every(k => uit.knopen.has(k))) { net.kruispunten.push([nr, d.model, d.begin, d.knopen, weg]); d.knopen.forEach(houd); }
    if (!weg) rij.push(heel ? [nr, d.t, s[0], s[1], e[0], e[1]] : [nr, d.t, d.x, d.z, d.x, d.z]);
  }
  return { delen: rij, steden: uit.steden, net };
}

function leesDefs(bestand) {
  const a = new Archief(bestand), uit = {}, wegsoorten = {}, modellen = {}, havens = {}, boten = {}, firmas = {};
  for (const b of a.bestanden(null, 4e6)) {
    if (b.length > 2e5 && b.toString('latin1', 0, 8) !== 'SiiNunit') continue;
    if (b.includes('road_look :')) for (const m of b.toString('latin1').replace(/^\s*(#|\/\/).*$/gm, '').matchAll(/road_look\s*:\s*road\.(\w+)\s*\{([^}]*)/g)) {
      const l = k => Array.from(m[2].matchAll(new RegExp(`lanes_${k}\\[\\d*\\]\\s*:\\s*(\\S+)`, 'g')), x => x[1]), links = l('left'), rechts = l('right'), alle = [...links, ...rechts].join();
      wegsoorten[m[1]] = [links.length, rechts.length, /motorway|freeway/.test(alle) ? 2 : /expressway|divided/.test(alle) ? 1 : 0];
    }
    if (b.includes('prefab_model :')) for (const m of b.toString('latin1').matchAll(/prefab_model\s*:\s*prefab\.(\w+)\s*\{[^}]*?prefab_desc\s*:\s*"([^"]+)"/g)) modellen[m[1]] = m[2];
    if (b.includes('ferry_data')) for (const m of b.toString('utf8').matchAll(/ferry_data\s*:\s*ferry\.(\w+)\s*\{([^}]*)/g)) havens[m[1]] = /ferry_name\s*:\s*"([^"]*)"/.exec(m[2])?.[1] || m[1];
    if (b.includes('ferry_connection')) for (const m of b.toString('latin1').matchAll(/ferry_connection\s*:\s*conn\.(\w+)\.(\w+)\s*\{([^}]*)/g)) boten[m[1] + ' ' + m[2]] = Number(/\btime\s*:\s*(\d+)/.exec(m[3])?.[1] || 300);
    if (b.includes('company_permanent')) for (const m of b.toString('utf8').matchAll(/company_permanent\s*:\s*company\.permanent\.(\w+)\s*\{([^}]*)/g)) firmas[m[1]] = /\bname\s*:\s*"([^"]*)"/.exec(m[2])?.[1] || m[1];
    if (!b.includes('city_data')) continue;
    const t = b.toString('utf8').replace(/^\s*(#|\/\/).*$/gm, '');
    for (const m of t.matchAll(/city_data\s*:\s*\.?city\.([a-z0-9_]+)\s*\{([^}]*)/g)) {
      const naam = /\bcity_name\s*:\s*"([^"]*)"/.exec(m[2]), land = /\bcountry\s*:\s*"?([a-z0-9_]+)/.exec(m[2]);
      if (naam && land) uit[m[1]] = { naam: naam[1], land: land[1] };
    }
  }
  a.sluit();
  return { steden: uit, wegsoorten, modellen, havens, boten, firmas };
}
// Zoekt de beschrijving van elk gebruikt kruispunt op in de archieven.
function leesModellen({ paden, archieven }) {
  const uit = {}, open = [];
  for (const f of archieven) try { open.push(new Archief(f)); } catch {}
  for (const [model, pad] of paden) for (const a of open) {
    const b = a.pak(pad); if (!b) continue;
    const p = leesPpd(b); if (p) uit[model] = { ...p, rotonde: /round/.test(pad) };
    break;
  }
  open.forEach(a => a.sluit());
  return uit;
}

if (!isMainThread && workerData?.taak) parentPort.postMessage({ kaart: leesArchief, defs: leesDefs, modellen: leesModellen }[workerData.taak](workerData.bestand));
const werk = (taak, bestand) => new Promise((ok, fout) => {
  const w = new Worker(__filename, { workerData: { taak, bestand } });
  w.once('message', ok); w.once('error', fout);
  w.once('exit', c => c && fout(new Error('Het lezen van de kaart stopte onverwacht.')));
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
  let klaar = 0; const totaal = archieven.length * 2 + 2;
  const stap = p => p.then(r => { meld(++klaar, totaal); return r; });
  const r = await samen([...archieven.map(f => () => stap(werk('kaart', f))), ...[def, ...archieven].map(f => () => stap(werk('defs', f)))], 6);
  const delen = new Map(); for (const a of r.slice(0, archieven.length)) for (const d of a.delen) delen.set(d[0], d);
  const D = r.slice(archieven.length), samenvoeg = k => Object.assign({}, ...D.map(d => d[k])), defs = samenvoeg('steden'), plek = {};
  for (const a of r.slice(0, archieven.length)) for (const [t, x, z, zonderNaam] of a.steden) {
    // Een stad heeft vaak meer stukken (haven, industrie). Het stuk zonder dit vlaggetje is waar het spel de naam zet.
    if (defs[t] && (!plek[t] || (plek[t][2] && !zonderNaam))) plek[t] = [x, z, zonderNaam];
  }
  const rond = v => Math.round(v * 10) / 10;
  const c = {
    sleutel,
    delen: [...delen.values()].map(d => [String(d[0]), d[1], ...d.slice(2).map(rond)]),
    steden: Object.entries(plek).map(([id, p]) => ({ id, ...defs[id], x: rond(p[0]), z: rond(p[1]) })),
  };
  // Het wegennet voor routes staat in een eigen bestand, want de kaart zelf heeft het niet nodig.
  const net = { wegen: new Map(), kruispunten: new Map(), knopen: new Map() };
  for (const a of r.slice(0, archieven.length)) { for (const w of a.net.wegen) net.wegen.set(w[0], w); for (const k of a.net.kruispunten) net.kruispunten.set(k[0], k); for (const [k, v] of a.net.knopen) net.knopen.set(k, v); }
  const H = samenvoeg('havens'), F = samenvoeg('firmas'), uniek = l => [...new Map(l.map(x => [x.slice(0, -2).join(), x])).values()];
  const havens = uniek(r.slice(0, archieven.length).flatMap(a => a.net.havens.filter(h => H[h[0]]).map(h => [h[0], H[h[0]], h[1], rond(h[2]), rond(h[3])])));
  const bedrijven = uniek(r.slice(0, archieven.length).flatMap(a => a.net.bedrijven.filter(b => defs[b[0]] && F[b[1]]).map(b => [b[0], b[1], b[2], rond(b[3]), rond(b[4])])));
  const alle = samenvoeg('modellen'), nodig = [...new Set([...net.kruispunten.values()].map(k => k[1]))].filter(m => alle[m]).map(m => [m, alle[m]]);
  const bronnen = ['base.scs', 'base_share.scs', 'base_map.scs', ...archieven.map(f => path.basename(f)), ...fs.readdirSync(map).filter(f => /^dlc_\w+\.scs$/.test(f))].map(f => path.join(map, f));
  const modellen = await stap(werk('modellen', { paden: nodig, archieven: [...new Set(bronnen)] }));
  // Tankstations en rustplaatsen: terreinen waar dat kan en die niet van een bedrijf zijn. Vlak bij elkaar telt als een.
  const vanBedrijf = new Set(bedrijven.map(b => String(b[2]))), plaatsen = [];
  for (const [uid, model, , K, verborgen] of net.kruispunten.values()) {
    const m = modellen[model]; if (verborgen || !m || !(m.tank || m.rust) || vanBedrijf.has(String(uid))) continue;
    const q = K.map(k => net.knopen.get(k)), x = q.reduce((s, p) => s + p[0], 0) / q.length, z = q.reduce((s, p) => s + p[1], 0) / q.length, al = plaatsen.find(p => Math.hypot(p[3] - x, p[4] - z) < 120);
    if (!al) plaatsen.push([m.tank, m.rust, uid, rond(x), rond(z)]); else { if (m.tank && !al[0]) al[2] = uid; al[0] ||= m.tank; al[1] ||= m.rust; }
  }
  const tekst = (k, v) => typeof v === 'bigint' ? String(v) : v;
  fs.mkdirSync(cachemap, { recursive: true });
  fs.writeFileSync(path.join(cachemap, 'net.json.gz'), zlib.gzipSync(JSON.stringify({ sleutel, havens, bedrijven, plaatsen, boten: Object.entries(samenvoeg('boten')), wegsoorten: samenvoeg('wegsoorten'), modellen, knopen: [...net.knopen].map(([k, v]) => [k, rond(v[0]), rond(v[1]), Math.round(v[2] * 1e4) / 1e4]), wegen: [...net.wegen.values()], kruispunten: [...net.kruispunten.values()] }, tekst), { level: 4 }));
  fs.writeFileSync(cache, zlib.gzipSync(JSON.stringify(c)));
  return c;
}
function leesNet(cachemap) { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(cachemap, 'net.json.gz')))); }
module.exports = { kaart, leesNet, token, WEG, KRUISPUNT, STAD };
