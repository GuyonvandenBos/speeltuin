'use strict';
// ETS2-kaart: laat zien welke wegen je nog mist. Draait alleen op deze computer en leest alleen; je saves blijven zoals ze zijn.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const zoek = require('./lib/zoek'), zlib = require('zlib'), { kaart, leesNet, WEG } = require('./lib/wegen'), { ontdekt, info } = require('./lib/save'), { maakIndeler, NAMEN } = require('./lib/land'),
  { Dash } = require('./lib/dash'), { Brug, instelling } = require('./lib/brug'), telemetrie = require('./lib/telemetrie');

const optie = n => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a && a.slice(n.length + 3); };
const POORT = Number(optie('poort') || 2319), CACHE = optie('cache') || zoek.cachemap(), SAVES = optie('saves');
const PUBLIC = path.join(__dirname, 'public');
const start = { klaar: false, stap: 0, totaal: 1, fout: null };
let K; // de kaart: vorm, soort, landen, steden

async function laadKaart() {
  const map = optie('spel') || zoek.spelmap();
  if (!map) throw new Error('Ik kan Euro Truck Simulator 2 niet vinden. Start met --spel="pad naar de map van het spel".');
  const k = await kaart(map, CACHE, (stap, totaal) => Object.assign(start, { stap, totaal }));
  const { indeel } = maakIndeler(JSON.parse(fs.readFileSync(path.join(PUBLIC, 'europa.json'))), k.steden);
  const n = k.delen.length, vorm = new Float32Array(n * 4), soort = new Uint8Array(n * 2), lengte = new Float64Array(n), nrs = new Array(n), landen = [];
  k.delen.forEach((d, i) => {
    vorm.set(d.slice(2), i * 4); nrs[i] = BigInt(d[0]);
    const l = indeel((d[2] + d[4]) / 2, (d[3] + d[5]) / 2); let li = landen.indexOf(l); if (li < 0) li = landen.push(l) - 1;
    soort[i * 2] = d[1] === WEG ? 0 : 1; soort[i * 2 + 1] = li;
    lengte[i] = d[1] === WEG ? Math.hypot(d[2] - d[4], d[3] - d[5]) : 0;
  });
  K = { n, sleutel: k.sleutel, vorm, soort, lengte, nrs, landen: landen.map(id => ({ id, naam: NAMEN[id] || id })), steden: k.steden };
  start.klaar = true;
}

// Een dag loopt tot 4 uur 's nachts, zodat een late rit nog bij vandaag hoort.
const dagBegin = nu => { const d = new Date(nu); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setHours(4, 0, 0, 0); return d; };
const dagen = new Map();
function beginVanVandaag(p) {
  const begin = dagBegin(Date.now()), dag = begin.toDateString(), oud = dagen.get(p.id);
  if (oud?.dag === dag) return oud;
  const f = path.join(CACHE, `vandaag-${p.id.replace(/[^\w-]/g, '')}.json`);
  let r;
  try { const j = JSON.parse(fs.readFileSync(f)); if (j.dag === dag) r = { ...j, nrs: new Set(j.nrs.map(BigInt)) }; } catch {}
  if (!r) {
    // Nieuwste save van voor vandaag, of anders de oudste van vandaag.
    const s = p.saves.find(x => x.tijd < begin.getTime()) || p.saves.at(-1);
    r = { dag, deel: info(s.info).deel, nrs: ontdekt(s.bestand) };
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ ...r, nrs: [...r.nrs].map(String) }));
  }
  dagen.set(p.id, r); return r;
}

const kies = id => { const a = zoek.profielen(SAVES); return { alle: a, p: a.find(x => x.id === id) || a[0] }; };
function stand(id) {
  const { alle, p } = kies(id);
  if (!p) throw new Error('Ik kan geen saves vinden. Start met --saves="pad naar de map profiles".');
  const s = p.saves[0], nu = ontdekt(s.bestand), i = info(s.info), eerst = beginVanVandaag(p);
  const status = Buffer.alloc(K.n), landen = K.landen.map(l => ({ ...l, totaal: 0, gehad: 0 }));
  for (let k = 0; k < K.n; k++) {
    const land = landen[K.soort[k * 2 + 1]]; land.totaal += K.lengte[k];
    if (nu.has(K.nrs[k])) { land.gehad += K.lengte[k]; status[k] = eerst.nrs.has(K.nrs[k]) ? 1 : 2; }
  }
  return {
    profiel: p.id, profielen: alle.map(x => ({ id: x.id, naam: x.naam })), tijd: s.tijd, deel: i.deel,
    erbij: i.deel !== null && eerst.deel !== null ? i.deel - eerst.deel : null, landen, status: status.toString('base64'),
  };
}
// Het spel kan net aan het schrijven zijn; dan lukt lezen een moment later wel.
async function standVeilig(id) {
  for (let poging = 0; ; poging++) try { return stand(id); } catch (e) { if (poging >= 4 || /^Ik kan/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 400)); }
}

// --- telefoon ---
let T = null; // { brug, dash, tel, truck }
async function startTelefoon() {
  const i = instelling(CACHE); if (!i) return;
  const nr = new Map(K.nrs.map((v, k) => [String(v), k])), t = T = { tel: 0, truck: false };
  t.dash = new Dash({ net: () => leesNet(CACHE), stuur: m => t.brug.stuur(m), index: v => nr.get(v) });
  let stop = null, tijd = 0;
  const bij = async () => { // stuurt de stand opnieuw als het spel heeft opgeslagen
    const s = kies().p?.saves[0]; if (!s || s.tijd === tijd || Date.now() - s.tijd < 1000) return; tijd = s.tijd;
    t.deel ??= new Map(t.dash.net.nrs.map((v, d) => [nr.get(v), d]));
    const st = await standVeilig(), b = Buffer.from(st.status, 'base64'); t.dash.ontdekt(ontdekt(s.bestand), s.tijd);
    for (let k = 0; k < K.n; k++) if (!b[k] && t.dash.gedacht.size && t.dash.gedacht.has(t.deel.get(k))) b[k] = 2; // net gereden, nog niet opgeslagen
    await t.brug.bestand('status', b);
  };
  t.brug = await new Brug(i, {
    telefoons(n, meer) {
      t.tel = n;
      if (n && !stop) { const s = (optie('proef') ? require('./tools/nep-truck') : telemetrie).volg(g => { t.truck = !!g; try { t.dash.truck(g); } catch (e) { console.error('Dash:', e.message); } }, t.dash, optie('proef')), k = setInterval(() => bij().catch(() => {}), 3000); stop = () => { s(); clearInterval(k); }; }
      if (!n && stop) { stop(); stop = null; tijd = 0; t.truck = false; t.dash.hier = null; }
      if (meer) tijd = 0;
    },
    async bericht(m) {
      if (m.t !== 'hoi') return t.dash.opdracht(m);
      if (m.kaart === K.sleutel) await t.brug.stuur({ t: 'kaartok' }); else await t.brug.bestand('kaart', kaartVoorTelefoon(), { sleutel: K.sleutel });
      await t.brug.bestand('plaatsen', JSON.stringify(t.dash.net.plaatsen.map(p => [p[0] ? 1 : 0, p[1] ? 1 : 0, Math.round(p[3]), Math.round(p[4])])));
      tijd = 0; await bij(); if (t.dash.lading) t.brug.stuur(t.dash.ladingBericht()); if (t.dash.gids) t.brug.stuur(t.dash.routeBericht()); if (!t.truck) t.brug.stuur({ t: 'geen' });
    },
  }).start();
  console.log('Telefoon: klik in de kaart op "Op je telefoon".');
}
function kaartVoorTelefoon() {
  const st = Buffer.from(JSON.stringify(K.steden.map(s => [leesbaar(s), Math.round(s.x), Math.round(s.z), GROOT.has(s.id) ? 1 : 0]).sort((a, b) => b[3] - a[3]))), kop = Buffer.alloc(8); kop.writeUInt32LE(K.n, 0); kop.writeUInt32LE(st.length, 4);
  const v = new Int32Array(K.n * 4); let x = 0, z = 0;
  for (let i = 0; i < K.n * 4; i += 4) { const a = Math.round(K.vorm[i]), b = Math.round(K.vorm[i + 1]); v[i] = a - x; v[i + 1] = b - z; v[i + 2] = Math.round(K.vorm[i + 2]) - a; v[i + 3] = Math.round(K.vorm[i + 3]) - b; x = a; z = b; }
  return Buffer.concat([kop, st, Buffer.alloc((4 - (8 + st.length) % 4) % 4), Buffer.from(v.buffer), Buffer.from(Uint8Array.from({ length: K.n }, (_, i) => K.soort[i * 2]))]);
}
// Namen in een ander schrift zijn lastig te lezen; dan gebruiken we de naam die het spel intern heeft.
const leesbaar = s => /\p{Script=Cyrillic}|\p{Script=Greek}/u.test(s.naam) ? s.id[0].toUpperCase() + s.id.slice(1).replace(/_/g, ' ') : s.naam;
const GROOT = new Set(['london', 'paris', 'berlin', 'madrid', 'lisboa', 'roma', 'wien', 'warszawa', 'oslo', 'stockholm', 'helsinki', 'kobenhavn', 'amsterdam', 'brussel', 'budapest', 'prague', 'bucuresti', 'reykjavik', 'edinburgh', 'tallinn', 'riga', 'vilnius', 'istanbul', 'zagreb', 'milano', 'barcelona', 'marseille', 'hamburg', 'munchen', 'athens', 'sofia', 'beograd', 'petersburg']);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer(async (q, a) => {
  const stuur = (type, b, code = 200) => { a.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); a.end(b); };
  const json = (o, code) => stuur('application/json', JSON.stringify(o), code);
  try {
    // Alleen deze computer: andere websites mogen hier niet via een omweg bij.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(q.headers.host || '')) return json({ fout: 'Alleen via localhost.' }, 403);
    const u = new URL(q.url, 'http://localhost'), id = u.searchParams.get('profiel');
    if (u.pathname === '/api/start') return json(start);
    if (u.pathname.startsWith('/api/') && !start.klaar) return json({ fout: start.fout || 'De kaart wordt nog gelezen.' }, 503);
    if (u.pathname === '/api/vorm') return stuur('application/octet-stream', Buffer.from(K.vorm.buffer));
    if (u.pathname === '/api/soort') return stuur('application/octet-stream', Buffer.from(K.soort.buffer));
    if (u.pathname === '/api/steden') return json(K.steden);
    if (u.pathname === '/api/stand') return json(await standVeilig(id));
    if (u.pathname === '/api/telefoon') return json(T?.brug ? { link: T.brug.link, telefoons: T.tel, truck: T.truck } : { link: null });
    if (u.pathname === '/api/live') {
      a.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); a.write(': hoi\n\n');
      let vorig = Number(u.searchParams.get('tijd')) || 0;
      const klok = setInterval(() => {
        try { const t = kies(id).p?.saves[0].tijd; if (t && t !== vorig && Date.now() - t > 1000) { vorig = t; a.write('data: nieuw\n\n'); } } catch {}
      }, 3000);
      return q.on('close', () => clearInterval(klok));
    }
    const f = path.join(PUBLIC, u.pathname === '/' ? 'index.html' : path.normalize(decodeURIComponent(u.pathname)));
    if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return json({ fout: 'Bestaat niet.' }, 404);
    stuur(TYPES[path.extname(f)] || 'application/octet-stream', fs.readFileSync(f));
  } catch (e) { json({ fout: e.message }, 500); }
});
const adres = `http://localhost:${POORT}`;
const open = () => { if (process.platform === 'win32' && !process.argv.includes('--stil')) spawn('cmd', ['/c', 'start', '', adres], { stdio: 'ignore', windowsHide: true }).on('error', () => {}); };
server.on('error', e => {
  if (e.code === 'EADDRINUSE') { console.log(`De kaart draait al: ${adres}`); open(); setTimeout(() => process.exit(0), 500); } else throw e;
});
server.listen(POORT, '127.0.0.1', () => {
  console.log(`ETS2-kaart: ${adres}\nLaat dit venster open. Stoppen: sluit het venster.`);
  open();
  laadKaart().then(() => { console.log(`Klaar: ${K.n} stukjes weg, ${K.steden.length} steden.`); return startTelefoon().catch(e => console.error('Telefoon:', e.message)); }, e => { start.fout = e.message; console.error(e.message); });
});
