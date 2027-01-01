'use strict';
// Rekent routes uit over het wegennet van het spel. Elk knooppunt telt dubbel: een keer per rijrichting.
const { plaats } = require('./vorm');
const LANGS = 150; // het spel telt ook mee wat je op deze afstand passeert (gemeten: ruim 200 m, dus dit is voorzichtig)
const SNEL = [60, 85, 105]; // aangenomen snelheid per soort weg: gewoon, autoweg, snelweg (km/u)
const LINKS = (x, z) => x < -31000 && z < -5300 && z > -62000; // hier rijdt het spel links (Groot-Brittannië)
const hoek = a => Math.atan2(Math.sin(a), Math.cos(a));
const koers = (dx, dz) => Math.atan2(-dx, -dz); // 0 is noord, tegen de klok in

class Hoop { // kleinste eerst
  constructor() { this.k = []; this.v = []; }
  get leeg() { return !this.k.length; }
  op(k, v) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  af() {
    const K = this.k, V = this.v, uit = [K[0], V[0]], k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return uit;
  }
}

class Net {
  constructor(n) {
    const nr = new Map(n.knopen.map((k, i) => [k[0], i])), N = n.knopen.length;
    this.bedrijven = n.bedrijven || []; this.plaatsen = n.plaatsen || []; // plaats: [tanken, rusten, terrein, x, z]
    this.x = Float64Array.from(n.knopen, k => k[1]); this.z = Float64Array.from(n.knopen, k => k[2]); this.yaw = Float64Array.from(n.knopen, k => k[3]);
    this.van = []; this.naar = []; this.lengte = []; this.klasse = []; this.deel = []; this.vorm = []; this.rotonde = []; this.strook = new Map(); this.nrs = []; this.zonderModel = 0;
    const erbij = (van, naar, lengte, klasse, deel, vorm, rotonde = false) => { this.van.push(van); this.naar.push(naar); this.lengte.push(lengte); this.klasse.push(klasse); this.deel.push(deel); this.vorm.push(vorm); this.rotonde.push(rotonde); };
    for (const [uid, a, b, soort, , verborgen] of n.wegen) {
      const s = n.wegsoorten[soort], A = nr.get(a), B = nr.get(b); if (verborgen || !s || A === undefined || B === undefined) continue;
      const d = this.nrs.push(uid) - 1, l = Math.hypot(this.x[A] - this.x[B], this.z[A] - this.z[B]) * 1.01, links = LINKS(this.x[A], this.z[A]);
      if (links ? s[0] : s[1]) erbij(A * 2, B * 2, l, s[2], d, null);
      if (links ? s[1] : s[0]) erbij(B * 2 + 1, A * 2 + 1, l, s[2], d, null);
    }
    for (const [uid, model, begin, knopen, verborgen] of n.kruispunten) {
      const K = knopen.map(k => nr.get(k)); if (verborgen || K.length < 2 || K.some(k => k === undefined)) continue;
      const d = this.nrs.push(uid) - 1, m = n.modellen[model], past = m && m.kanten.length === K.length;
      const kijkt = (k, dx, dz) => -Math.sin(this.yaw[k]) * dx - Math.cos(this.yaw[k]) * dz >= 0 ? 0 : 1;
      if (!past) { // beschrijving onbekend: alles met alles verbinden, want een route missen is erger dan een bocht te veel
        this.zonderModel++; const mx = K.reduce((s, k) => s + this.x[k], 0) / K.length, mz = K.reduce((s, k) => s + this.z[k], 0) / K.length;
        for (const a of K) for (const b of K) if (a !== b) erbij(a * 2 + kijkt(a, mx - this.x[a], mz - this.z[a]), b * 2 + kijkt(b, this.x[b] - mx, this.z[b] - mz), Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]) * 1.1, 0, d, null);
        continue;
      }
      const wie = p => K[(p - begin % K.length + K.length) % K.length], wereld = plaats(K.map(k => [this.x[k], this.z[k], this.yaw[k]]), m.kanten, begin);
      for (const [i, j, l, pad] of m.paden) {
        const w = pad.map(wereld), q = w.length, a = wie(i), b = wie(j);
        erbij(a * 2 + kijkt(a, w[1][0] - w[0][0], w[1][1] - w[0][1]), b * 2 + kijkt(b, w[q - 1][0] - w[q - 2][0], w[q - 1][1] - w[q - 2][1]), l, 0, d, w, m.rotonde);
        if (m.stroken?.[i]?.length > 1) this.strook.set(this.van.length - 1, [m.stroken[i], j]);
      }
    }
    this.echt = this.van.length; this.n = N * 2;
    // Waar de weg ophoudt (een bedrijfsterrein of doodlopende straat) mag je keren.
    const door = new Uint8Array(this.n), komt = new Uint8Array(this.n); for (const v of this.van) door[v] = 1; for (const v of this.naar) komt[v] = 1;
    for (let s = 0; s < this.n; s++) if (komt[s] && !door[s] && door[s ^ 1]) erbij(s, s ^ 1, 300, 0, -1, [[this.x[s >> 1], this.z[s >> 1]], [this.x[s >> 1], this.z[s >> 1]]]);
    // Boten en treinen: van het haventerrein hier naar het haventerrein daar.
    this.boot = new Map(); this.terrein = new Map(n.kruispunten.map(k => [k[0], k[3].map(x => nr.get(x)).filter(x => x !== undefined)]));
    const haven = new Map(); for (const [id, naam, terrein, x, z] of n.havens || []) { const K = this.terrein.get(terrein); if (K?.length) haven.set(id, { naam, x, z, erin: K.map(k => k * 2 + (-Math.sin(this.yaw[k]) * (x - this.x[k]) - Math.cos(this.yaw[k]) * (z - this.z[k]) >= 0 ? 0 : 1)) }); }
    const tijd = new Map(); for (const [k, t] of n.boten || []) { const [a, b] = k.split(' '); tijd.set(k, t); if (!tijd.has(b + ' ' + a)) tijd.set(b + ' ' + a, t); }
    for (const [k, t] of tijd) {
      const [A, B] = k.split(' ').map(i => haven.get(i)); if (!A || !B) continue;
      for (const s of A.erin) if (komt[s]) for (const u of B.erin) if (door[u ^ 1]) { this.boot.set(this.van.length, { naar: B.naam, trein: /^tunnel/.test(k) }); erbij(s, u ^ 1, 1500 + t * 50, 0, -1, [[this.x[s >> 1], this.z[s >> 1]], [this.x[u >> 1], this.z[u >> 1]]]); }
    }
    this.m = this.van.length;
    this.eerste = new Int32Array(this.n + 1); for (const v of this.van) this.eerste[v + 1]++;
    for (let i = 0; i < this.n; i++) this.eerste[i + 1] += this.eerste[i];
    const plek = this.eerste.slice(); this.uit = new Int32Array(this.m); this.van.forEach((v, e) => { this.uit[plek[v]++] = e; });
    this.af = new Float64Array(this.n); this.via = new Int32Array(this.n); this.ronde = new Int32Array(this.n); this.nu = 0;
    // Midden van elk onderdeel, om snel te vinden wat je in het voorbijgaan meepakt.
    const M = this.nrs.length, t = new Uint16Array(M); this.mx = new Float64Array(M); this.mz = new Float64Array(M);
    for (let e = 0; e < this.echt; e++) { const d = this.deel[e]; for (const k of [this.van[e] >> 1, this.naar[e] >> 1]) { this.mx[d] += this.x[k]; this.mz[d] += this.z[k]; t[d]++; } }
    this.middens = new Map(); for (let d = 0; d < M; d++) if (t[d]) { this.mx[d] /= t[d]; this.mz[d] /= t[d]; const v = Math.floor(this.mx[d] / LANGS) * 4096 + Math.floor(this.mz[d] / LANGS), l = this.middens.get(v); l ? l.push(d) : this.middens.set(v, [d]); }
    this.langsVan = new Map();
    this.vakken = new Map();
    for (let e = 0; e < this.echt; e++) {
      const a = this.van[e] >> 1, b = this.naar[e] >> 1, k = Math.max(1, Math.ceil(Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]) / 150)); let vorig;
      for (let i = 0; i <= k; i++) { const v = Math.floor((this.x[a] + (this.x[b] - this.x[a]) * i / k) / 200) * 4096 + Math.floor((this.z[a] + (this.z[b] - this.z[a]) * i / k) / 200); if (v === vorig) continue; vorig = v; let l = this.vakken.get(v); if (!l) this.vakken.set(v, l = []); l.push(e); }
    }
  }

  // Onderdelen die je meepakt als je op deze plek bent, of als je stuk `e` rijdt.
  rond(x, z, uit = []) {
    const vx = Math.floor(x / LANGS), vz = Math.floor(z / LANGS);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of this.middens.get((vx + i) * 4096 + vz + j) || []) if ((this.mx[d] - x) ** 2 + (this.mz[d] - z) ** 2 <= LANGS * LANGS) uit.push(d);
    return uit;
  }
  langs(e) {
    let l = this.langsVan.get(e); if (l) return l; if (this.boot.has(e)) return [];
    const a = this.van[e] >> 1, b = this.naar[e] >> 1, n = Math.ceil(Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]) / 60) || 1, s = new Set(this.deel[e] >= 0 ? [this.deel[e]] : []);
    for (let i = 0; i <= n; i++) for (const d of this.rond(this.x[a] + (this.x[b] - this.x[a]) * i / n, this.z[a] + (this.z[b] - this.z[a]) * i / n)) s.add(d);
    this.langsVan.set(e, l = [...s]); return l;
  }

  // Rijd je echt op een weg: dichtbij en in de richting van die weg?
  opWeg(x, z, k, alleenWegen = false) { return this.bij(x, z, k, 16).some(q => (!alleenWegen || !this.vorm[q.e]) && Math.abs(hoek(q.koers - k)) < .7); }
  // Op een terrein: vlak bij een bedrijf, tankstation of rustplaats en niet op een doorgaande weg.
  opTerrein(x, z, k) { const bij = b => Math.hypot(b[3] - x, b[4] - z) < 140; return (this.bedrijven.some(bij) || this.plaatsen.some(bij)) && !this.opWeg(x, z, k, true); }

  punten(e) {
    if (this.vorm[e]) return this.vorm[e];
    const a = this.van[e] >> 1, b = this.naar[e] >> 1, l = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]), t1 = this.van[e] & 1 ? Math.PI : 0, t2 = this.naar[e] & 1 ? Math.PI : 0;
    const p = [], n = Math.max(1, Math.round(l / 18)), ax = -Math.sin(this.yaw[a] + t1) * l, az = -Math.cos(this.yaw[a] + t1) * l, bx = -Math.sin(this.yaw[b] + t2) * l, bz = -Math.cos(this.yaw[b] + t2) * l;
    for (let i = 0; i <= n; i++) { const t = i / n, t_2 = t * t, t_3 = t_2 * t, h1 = 2 * t_3 - 3 * t_2 + 1, h2 = t_3 - 2 * t_2 + t, h3 = 3 * t_2 - 2 * t_3, h4 = t_3 - t_2; p.push([h1 * this.x[a] + h2 * ax + h3 * this.x[b] + h4 * bx, h1 * this.z[a] + h2 * az + h3 * this.z[b] + h4 * bz]); }
    return p;
  }

  // Dichtstbijzijnde stukken weg bij een plek. Met `kijk` (koers) telt ook of je die kant op rijdt.
  bij(x, z, kijk = null, straal = 400) {
    const uit = [], gezien = new Set(), vx = Math.floor(x / 200), vz = Math.floor(z / 200), r = Math.ceil(straal / 200);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const e of this.vakken.get((vx + i) * 4096 + vz + j) || []) {
      if (gezien.has(e)) continue; gezien.add(e);
      const q = opLijn(this.punten(e), x, z); if (q.af > straal) continue;
      uit.push({ e, ...q, kosten: q.af + (kijk === null ? 0 : 45 * (1 - Math.cos(q.koers - kijk))) });
    }
    return uit.sort((a, b) => a.kosten - b.kosten);
  }

  // Dijkstra vanaf een of meer starttoestanden. `klaar(e)` stopt zodra een stuk weg goed is.
  zoek(starts, gewicht, klaar, max = Infinity) {
    const nu = ++this.nu, H = new Hoop(), { af, via, ronde } = this;
    for (const [s, k] of starts) if (ronde[s] !== nu || k < af[s]) { ronde[s] = nu; af[s] = k; via[s] = -1; H.op(k, s); }
    while (!H.leeg) {
      const [k, s] = H.af(); if (k > af[s]) continue; if (k > max) break;
      for (let i = this.eerste[s]; i < this.eerste[s + 1]; i++) {
        const e = this.uit[i];
        if (klaar(e, k)) { const pad = [e]; for (let t = s; via[t] >= 0; t = this.van[via[t]]) pad.push(via[t]); return pad.reverse(); }
        const t = this.naar[e], d = k + gewicht(e); if (d === Infinity) continue; if (ronde[t] === nu && af[t] <= d) continue;
        ronde[t] = nu; af[t] = d; via[t] = e; H.op(d, t);
      }
    }
    return null;
  }
}

// Met `kijk` telt de rijrichting mee, want een route kan dezelfde weg heen en terug gebruiken.
function opLijn(p, x, z, kijk = null) {
  let best = { af: Infinity, kosten: Infinity }, s = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l = Math.hypot(dx, dz); if (!l) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), af = Math.hypot(ax + dx * t - x, az + dz * t - z);
    const k = koers(dx, dz), kosten = af + (kijk === null ? 0 : 20 * (1 - Math.cos(k - kijk)));
    if (kosten < best.kosten) best = { af, kosten, langs: s + t * l, koers: k, i };
    s += l;
  }
  return best;
}

// Van begin (plek + koers) naar doel. `gemist(deel)` zegt of je een stuk nog niet hebt gehad.
function naarDoel(net, hier, doel, { rood = false, gemist = () => false } = {}) {
  const start = net.bij(hier.x, hier.z, hier.koers)[0], K = net.terrein.get(doel.terrein); if (!start) return null;
  // Bij een bedrijf rijden we tot de ingang van het terrein, anders tot het dichtstbijzijnde stuk weg.
  let goed = new Set(); if (K?.length) for (let e = 0; e < net.echt; e++) if (K.includes(net.naar[e] >> 1)) goed.add(e);
  if (goed.size) doel = { ...doel, ingang: true }; else { const eind = net.bij(doel.x, doel.z, null, 1500).slice(0, 12); if (!eind.length) return null; goed = new Set(eind.filter(q => q.af < eind[0].af + 15).map(q => q.e)); }
  const gewicht = rood ? e => net.lengte[e] * (gemist(net.deel[e]) ? .35 : 1.3) : e => net.lengte[e] / SNEL[net.klasse[e]] * 60;
  // Vanaf een terrein kun je beide kanten op, dus dan kiezen we de kant die het snelst is.
  if (hier.koers === null) {
    const s = net.bij(hier.x, hier.z).filter(q => q.af < start.af + 12), pad = net.zoek(s.map(q => [net.naar[q.e], 0]), gewicht, k => goed.has(k)), e = pad && s.find(q => net.naar[q.e] === net.van[pad[0]]);
    return e ? maakRoute(net, [e.e, ...pad], hier, doel) : doel.ingang ? naarDoel(net, hier, { x: doel.x, z: doel.z }, { rood, gemist }) : null;
  }
  // Loopt de weg dood in je rijrichting, dan mag je eerst keren.
  for (const e of [start.e, ander(net, start, hier)]) {
    if (e === null) continue;
    if (e === start.e && goed.has(e) && !doel.ingang && opLijn(net.punten(e), doel.x, doel.z).langs > start.langs) return maakRoute(net, [e], hier, doel);
    const pad = net.zoek([[net.naar[e], 0]], gewicht, k => goed.has(k)); if (pad) return { ...maakRoute(net, [e, ...pad], hier, doel), eerstKeren: e !== start.e };
  }
  // Is de ingang van het terrein niet te bereiken, dan tot de dichtstbijzijnde weg.
  return doel.ingang ? naarDoel(net, hier, { x: doel.x, z: doel.z }, { rood, gemist }) : null;
}
const ander = (net, start, hier) => net.bij(hier.x, hier.z, hier.koers + Math.PI)[0]?.e ?? null;
// De dichtstbijzijnde plekken om te tanken en te rusten, gerekend over de weg en in je rijrichting.
function inDeBuurt(net, hier, aantal = 3, max = 60000) {
  const start = net.bij(hier.x, hier.z, hier.koers ?? null)[0]; if (!start) return [];
  const bij = new Map(); net.plaatsen.forEach((p, i) => { for (const k of net.terrein.get(p[2]) || []) bij.set(k, i); });
  const vrij = hier.koers ?? null, zoek = s => vanaf(net, s, bij, aantal, max);
  // Vanaf een terrein mag je beide kanten op. Loopt de weg in je rijrichting dood, dan kijken we de andere kant op.
  if (vrij === null) return zoek(net.bij(hier.x, hier.z).filter(q => q.af < start.af + 12).map(q => q.e));
  const l = zoek([start.e]), a = l.length ? null : ander(net, start, hier); return a === null ? l : zoek([a]);
}
function vanaf(net, starts, bij, aantal, max) {
  const uit = [], gezien = new Set(), tel = [0, 0];
  net.zoek(starts.map(e => [net.naar[e], 0]), e => net.boot.has(e) ? Infinity : net.lengte[e], (e, k) => {
    const i = bij.get(net.naar[e] >> 1); if (i === undefined || gezien.has(i)) return false;
    const p = net.plaatsen[i]; gezien.add(i); let mee = false; for (const s of [0, 1]) if (p[s] && tel[s] < aantal) { tel[s]++; mee = true; }
    if (mee) uit.push({ i, tank: p[0], rust: p[1], af: Math.round(k + net.lengte[e]) });
    return tel[0] >= aantal && tel[1] >= aantal;
  }, max);
  return uit.sort((a, b) => a.af - b.af);
}
// Rijdt steeds naar het dichtstbijzijnde stuk dat je nog mist, tot de route lang genoeg is.
// `hard(d)`: dit telde eerder niet mee bij het langsrijden, dus daar moet je echt overheen.
function langsRood(net, hier, gemist, lengte = 25000, hard = () => false) {
  const start = net.bij(hier.x, hier.z, hier.koers)[0]; if (!start) return null;
  const r = rondje(net, start.e, hier, gemist, lengte, hard); if (r) return r;
  const e = ander(net, start, hier), k = e !== null && e !== start.e && rondje(net, e, hier, gemist, lengte, hard);
  return k ? { ...k, eerstKeren: true } : null;
}
function rondje(net, begin, hier, gemist, lengte, hard) {
  const start = { e: begin }, pad = [start.e], gehad = new Set();
  const telt = (e, d) => gemist(d) && !gehad.has(d) && (d === net.deel[e] || !hard(d)), pak = e => { for (const d of net.langs(e)) if (telt(e, d)) gehad.add(d); }; pak(start.e); let s = net.naar[start.e], tot = net.lengte[start.e], rood = 0;
  while (tot < lengte) {
    const p = net.zoek([[s, 0]], e => net.boot.has(e) ? Infinity : net.lengte[e], e => net.langs(e).some(d => telt(e, d))); if (!p) break;
    for (const e of p) { pad.push(e); tot += net.lengte[e]; if (gemist(net.deel[e])) rood += net.lengte[e]; pak(e); }
    s = net.naar[p.at(-1)];
  }
  if (pad.length < 2) return null;
  const r = maakRoute(net, pad, hier, null); r.rood = rood; return r;
}

function maakRoute(net, stukken, hier, doel) {
  const lijn = [], grens = [], over = new Set(); // grens[i] = index in lijn waar stuk i begint
  stukken.forEach(e => { const p = net.punten(e); grens.push(Math.max(0, lijn.length - 1)); if (net.boot.has(e)) over.add(lijn.length); for (const q of p) { const v = lijn.at(-1); if (!v || Math.hypot(v[0] - q[0], v[1] - q[1]) > .5) lijn.push(q); } });
  const s = [0]; for (let i = 1; i < lijn.length; i++) s.push(s[i - 1] + (over.has(i) ? 0 : Math.hypot(lijn[i][0] - lijn[i - 1][0], lijn[i][1] - lijn[i - 1][1]))); // de overtocht telt niet als rijden
  const begin = hier ? opLijn(net.punten(stukken[0]), hier.x, hier.z).langs || 0 : 0;
  let eind = s.at(-1); if (doel && !doel.ingang) eind = s[grens.at(-1)] + (opLijn(net.punten(stukken.at(-1)), doel.x, doel.z).langs || 0);
  const acties = [];
  stukken.forEach((e, i) => { if (i) { const a = actie(net, e); if (a) acties.push({ ...a, bij: s[grens[i]] }); } });
  const stroken = []; stukken.forEach((e, i) => { const l = i && rijstroken(net, e); if (l) stroken.push({ bij: s[grens[i]], l }); });
  // Een groot knooppunt bestaat vaak uit meer stukken; dezelfde aanwijzing vlak erna is dubbelop.
  const schoon = acties.filter((a, i) => a.bij > begin && a.bij < eind && !(i && acties[i - 1].soort === a.soort && /aanhouden/.test(a.soort) && a.bij - acties[i - 1].bij < 60));
  return { lijn, s, begin, eind, stroken, acties: schoon, delen: stukken.map(e => net.deel[e]) };
}
const richting = (p, achter) => { const n = p.length; if (!achter) { for (let i = 1; i < n; i++) if (Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]) > 3) return koers(p[i][0] - p[0][0], p[i][1] - p[0][1]); } else for (let i = n - 2; i >= 0; i--) if (Math.hypot(p[i][0] - p[n - 1][0], p[i][1] - p[n - 1][1]) > 3) return koers(p[n - 1][0] - p[i][0], p[n - 1][1] - p[i][1]); return koers(p[n - 1][0] - p[0][0], p[n - 1][1] - p[0][1]); };
// Welke rijstroken leiden naar stuk `e`? Per strook van links naar rechts: [goed, pijlen]. Niets als het niet uitmaakt.
// Pijlen: l links, r rechts, d rechtdoor, sl en sr schuin. De pijl van je route staat voorop.
function rijstroken(net, e) {
  const q = net.strook.get(e); if (!q) return null; const [S, j] = q; if (S.every(u => u.includes(j)) || !S.some(u => u.includes(j))) return null;
  const v = net.van[e], k0 = net.yaw[v >> 1] + (v & 1 ? Math.PI : 0), uit = new Map();
  for (const k of net.uit.subarray(net.eerste[v], net.eerste[v + 1])) { const t = net.strook.get(k); if (!t || t[0] !== S) continue; const p = net.punten(k), a = p[0], b = p.at(-1); uit.set(t[1], { bocht: hoek(richting(p, true) - k0) * 180 / Math.PI, zij: -Math.cos(k0) * (b[0] - a[0]) + Math.sin(k0) * (b[1] - a[1]) }); }
  const vlak = [...uit.values()].filter(u => Math.abs(u.bocht) <= 40).sort((a, b) => Math.abs(a.zij) - Math.abs(b.zij));
  const pijl = u => Math.abs(u.bocht) > 40 ? u.bocht > 0 ? 'l' : 'r' : u === vlak[0] && !(vlak.length === 2 && Math.abs(vlak[1].zij) - Math.abs(u.zij) < .7) ? 'd' : u.zij > 0 ? 'sl' : 'sr', mijn = pijl(uit.get(j));
  return S.map(u => { const p = [...new Set(u.filter(x => uit.has(x)).map(x => pijl(uit.get(x))))], goed = u.includes(j); return [goed ? 1 : 0, goed ? [mijn, ...p.filter(x => x !== mijn)] : p]; });
}
function actie(net, e) {
  const b = net.boot.get(e); if (b) return { soort: b.trein ? 'trein' : 'boot', naar: b.naar };
  if (net.deel[e] < 0) return { soort: 'keren' };
  const v = net.van[e], keus = [...net.uit.subarray(net.eerste[v], net.eerste[v + 1])]; if (keus.length < 2) return null;
  const k0 = net.yaw[v >> 1] + (v & 1 ? Math.PI : 0), bocht = k => hoek(richting(net.punten(k), true) - k0) * 180 / Math.PI, mijn = bocht(e); // plus is links
  if (net.rotonde[e]) return { soort: 'rotonde', afslag: keus.filter(k => net.lengte[k] < net.lengte[e]).length + 1, hoek: Math.round(mijn), links: LINKS(net.x[v >> 1], net.z[v >> 1]) };
  const zij = k => { const p = net.punten(k), a = p[0], b = p.at(-1), dx = b[0] - a[0], dz = b[1] - a[1]; return -Math.cos(k0) * dx + Math.sin(k0) * dz; }; // plus is links
  if (Math.abs(mijn) > 150) return { soort: 'keren' };
  if (Math.abs(mijn) > 40) return { soort: mijn > 0 ? 'links' : 'rechts' };
  const naast = keus.filter(k => k !== e && Math.abs(bocht(k)) <= 40); if (!naast.length) return Math.abs(mijn) > 25 ? { soort: mijn > 0 ? 'links' : 'rechts' } : null;
  const z = zij(e), links = naast.every(k => zij(k) < z), rechts = naast.every(k => zij(k) > z);
  // Blijf je gewoon op de doorgaande weg, dan hoeft er niets gezegd te worden.
  if (naast.every(k => Math.abs(z) < Math.abs(zij(k)) - .7)) return null;
  return links ? { soort: 'links aanhouden' } : rechts ? { soort: 'rechts aanhouden' } : null;
}
module.exports = { Net, naarDoel, langsRood, inDeBuurt, opLijn, hoek, koers, LINKS };
