'use strict';
const $ = i => document.getElementById(i), doek = $('kaart'), ctx = doek.getContext('2d');
const KLEUR = ['#ff6a5c', '#6f8299', '#3ddc97'], VAK = 1500, PIJL = {
  links: 'M34 42V26a8 8 0 0 0-8-8H10M19 8 9 18l10 10', rechts: 'M14 42V26a8 8 0 0 1 8-8h16M29 8l10 10-10 10',
  'links aanhouden': 'M28 43V30L14 12M13 24V10h13', 'rechts aanhouden': 'M20 43V30l14-18M35 24V10H22', keren: 'M34 42V18a10 10 0 0 0-20 0v14M5 24l9 10 9-10',
  boot: 'M8 30h32l-5 11H13zM14 30V19h20v11M24 19V9', trein: 'M14 8h20v25H14zM14 22h20M18 42l4-9M30 42l-4-9',
  rotonde: 'M24 45V34M24 34a10 10 0 1 1 10-10M34 24h10M38 17l7 7-7 7', recht: 'M24 42V8M13 19 24 7l11 12' };
const WAT = { links: 'Linksaf', rechts: 'Rechtsaf', 'links aanhouden': 'Links aanhouden', 'rechts aanhouden': 'Rechts aanhouden', keren: 'Keren' };
let ws, sleutel, kamer, vorm, soort, steden = [], status, europa, vakken = new Map(), stukken = {}, route = null, gids = null, pos = [], keus = null, plaatsen = [], taal = ['nl', 'en', 'uit'].includes(localStorage.stem) ? localStorage.stem : 'nl', laatste = 0;
const zicht = { x: -39000, z: -12000, s: .25, k: 0, volg: true };

// --- verbinding ---
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function sleutels() {
  const ruw = location.hash.slice(1); if (ruw.length < 40) throw new Error('Open deze pagina met de QR-code op je pc.');
  sleutel = await crypto.subtle.importKey('raw', b64(ruw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  kamer = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kamer' + ruw))), b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
function verbind() {
  ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/kamer/${kamer}`, ['ets2']); ws.binaryType = 'arraybuffer'; let rij = Promise.resolve(), klok;
  ws.onopen = async () => { klok = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); stuur({ t: 'hoi', kaart: (await bewaard('sleutel')) || null }); };
  ws.onmessage = e => { if (typeof e.data === 'string') return; rij = rij.then(async () => { const b = new Uint8Array(e.data); await ontvang(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, sleutel, b.subarray(12))))); }).catch(x => console.warn(x.message)); };
  ws.onclose = e => { clearInterval(klok); meld(e.code === 4001 ? 'Start de kaart op je pc.' : 'Verbinding kwijt. Ik probeer het opnieuw.', true); setTimeout(verbind, e.code === 4001 ? 5000 : 2000); };
}
async function stuur(m) { if (ws?.readyState !== 1) return; const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sleutel, new TextEncoder().encode(JSON.stringify(m)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); ws.send(b); }
const pakUit = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

// De kaart bewaren we op de telefoon, want die verandert alleen na een update van het spel.
const db = new Promise((ok, fout) => { const r = indexedDB.open('dash', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => fout(r.error); });
const bewaard = async k => { try { const d = await db; return await new Promise(ok => { const r = d.transaction('k').objectStore('k').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); } catch { return null; } };
const bewaar = async (k, v) => { try { (await db).transaction('k', 'readwrite').objectStore('k').put(v, k); } catch {} };

async function ontvang(m) {
  if (m.t === 'pos') {
    pos.push({ ...m, op: performance.now() }); if (pos.length > 4) pos.shift(); laatste = performance.now(); meters(m); if (melden.vast && vorm) stilte();
  } else if (m.t === 'geen') { pos = []; meld('Wacht op je truck. Stap in het spel in je cabine.', true); }
  else if (m.t === 'gids') { gids = m; actie(); }
  else if (m.t === 'zeg') zeg(m.tekst, m.spoed);
  else if (m.t === 'gehad') for (const i of m.i) zet(i, 2);
  else if (m.t === 'route') { route = m.lijn && m; gids = null; $('rondje').hidden = !!route; $('bezig').hidden = !route; $('actie').hidden = true; keus = null; $('keus').hidden = true; toonLading(); if (route) zicht.volg = true; }
  else if (m.t === 'lading') { lading = m.l; toonLading(); }
  else if (m.t === 'buurt') toonBuurt(m.l);
  else if (m.t === 'fout') meld(m.tekst);
  else if (m.t === 'kaartok') await kaart(await bewaard('kaart'));
  else if (m.t === 'stuk') {
    const s = stukken[m.naam] ??= []; if (m.i === 0) s.length = 0; s[m.i] = b64(m.d); if (!vorm) meld(`Kaart laden: ${Math.round((m.i + 1) / m.van * 100)}%`, true);
    if (m.i < m.van - 1) return; delete stukken[m.naam]; const b = new Uint8Array(await new Blob(s).arrayBuffer());
    if (m.naam === 'kaart') { await bewaar('kaart', b); await bewaar('sleutel', m.sleutel); await kaart(b); }
    if (m.naam === 'plaatsen') plaatsen = JSON.parse(new TextDecoder().decode(await pakUit(b)));
    if (m.naam === 'status') { status = await pakUit(b); bouw(); }
  }
}
async function kaart(ingepakt) {
  const b = await pakUit(ingepakt), d = new DataView(b.buffer), n = d.getUint32(0, true), t = d.getUint32(4, true); let o = 8;
  steden = JSON.parse(new TextDecoder().decode(b.subarray(o, o + t))); o += t; o += (4 - o % 4) % 4;
  // Opgeslagen als verschil met de vorige, want dat pakt veel kleiner in.
  const v = new Int32Array(b.buffer, o, n * 4); soort = b.subarray(o + n * 16, o + n * 17); vorm = new Int32Array(n * 4); let x = 0, z = 0;
  for (let i = 0; i < n * 4; i += 4) { vorm[i] = x += v[i]; vorm[i + 1] = z += v[i + 1]; vorm[i + 2] = x + v[i + 2]; vorm[i + 3] = z + v[i + 3]; }
  bouw(); stilte();
}

// --- tekenen ---
function bouw() {
  if (!vorm || !status) return; vakken = new Map();
  for (let i = 0; i < status.length; i++) { const k = Math.floor(vorm[i * 4] / VAK) + ',' + Math.floor(vorm[i * 4 + 1] / VAK); let v = vakken.get(k); if (!v) vakken.set(k, v = { l: [], p: null }); v.l.push(i); }
}
function zet(i, s) { if (!status) return; status[i] = s; const v = vakken.get(Math.floor(vorm[i * 4] / VAK) + ',' + Math.floor(vorm[i * 4 + 1] / VAK)); if (v) v.p = null; }
function paden(v) {
  const p = v.p = { weg: [0, 1, 2].map(() => new Path2D()), punt: [0, 1, 2].map(() => new Path2D()) };
  for (const i of v.l) { const a = vorm[i * 4], b = vorm[i * 4 + 1], s = status[i]; if (soort[i]) { p.punt[s].moveTo(a + 5, b); p.punt[s].arc(a, b, 5, 0, 7); } else { p.weg[s].moveTo(a, b); p.weg[s].lineTo(vorm[i * 4 + 2], vorm[i * 4 + 3]); } }
  return p;
}
const meng = (a, b, t) => a + (b - a) * t, hoek = a => Math.atan2(Math.sin(a), Math.cos(a));
function truck(nu) {
  if (!pos.length) return null; const t = nu - 260, b = pos.find(p => p.op >= t) || pos.at(-1), a = pos[pos.indexOf(b) - 1] || b, f = a === b ? 1 : Math.min(1.5, Math.max(0, (t - a.op) / (b.op - a.op || 1)));
  return { x: meng(a.x, b.x, f), z: meng(a.z, b.z, f), k: a.k + hoek(b.k - a.k) * f, v: b.v };
}
let W = 0, H = 0, dpr = 1, vorigeTijd = 0, metersBoven = 1e4;
new ResizeObserver(() => { metersBoven = $('meters').offsetTop; }).observe($('meters')); // je truck moet boven de snelheid blijven
function teken(nu) {
  requestAnimationFrame(teken); if (nu - vorigeTijd < 30) return; const dt = Math.min(.1, (nu - vorigeTijd) / 1000); vorigeTijd = nu;
  const n = Math.min(3, devicePixelRatio || 1), w = innerWidth, h = innerHeight; if (w !== W || h !== H || n !== dpr) { W = w; H = h; dpr = n; doek.width = W * dpr; doek.height = H * dpr; metersBoven = $('meters').offsetTop; }
  const t = truck(nu), liggend = W > H;
  if (t && zicht.volg) { const wil = gids?.over < 180 && gids.actie ? .62 : meng(.5, .24, Math.min(1, t.v / 90)); zicht.s = meng(zicht.s, wil, 1 - Math.exp(-dt * 1.5)); zicht.x = t.x; zicht.z = t.z; zicht.k += hoek(t.k - zicht.k) * (1 - Math.exp(-dt * 6)); }
  const mx = liggend ? W * .58 : W / 2, my = zicht.volg ? (liggend ? H * .72 : Math.min(H * .66, metersBoven - 42)) : H / 2, c = Math.cos(zicht.k), s = Math.sin(zicht.k), S = zicht.s;
  const A = S * dpr, wereld = () => ctx.setTransform(A * c, A * s, -A * s, A * c, (mx - S * (zicht.x * c - zicht.z * s)) * dpr, (my - S * (zicht.x * s + zicht.z * c)) * dpr);
  const scherm = (x, z) => [mx + S * ((x - zicht.x) * c - (z - zicht.z) * s), my + S * ((x - zicht.x) * s + (z - zicht.z) * c)]; teken.naar = (px, py) => { const a = (px - mx) / S, b = (py - my) / S; return [zicht.x + a * c + b * s, zicht.z - a * s + b * c]; };
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0e141c'; ctx.fillRect(0, 0, doek.width, doek.height); wereld(); ctx.lineCap = ctx.lineJoin = 'round';
  if (europa) { ctx.fillStyle = '#1a2431'; ctx.fill(europa, 'evenodd'); ctx.strokeStyle = '#33435a'; ctx.lineWidth = 1 / S; ctx.stroke(europa); }
  const R = Math.hypot(W, H) / S, zien = [], grof = S < .012; // heel ver uitgezoomd tekenen we alleen de lijnen
  for (let i = Math.floor((zicht.x - R) / VAK) - 1; i <= (zicht.x + R) / VAK; i++) for (let j = Math.floor((zicht.z - R) / VAK) - 1; j <= (zicht.z + R) / VAK; j++) { const v = vakken.get(i + ',' + j); if (v) zien.push(v.p || paden(v)); }
  const dik = Math.max(1.3, Math.min(7, 2 + S * 11));
  for (const q of [1, 0, 2]) { ctx.strokeStyle = ctx.fillStyle = KLEUR[q]; ctx.lineWidth = dik / S; for (const v of zien) { ctx.stroke(v.weg[q]); if (!grof && S > .06) ctx.fill(v.punt[q]); } }
  if (route) {
    const van = gids ? gids.s : route.begin, tot = S > .08 ? van + 5000 : Infinity; let i = 1; while (i < route.s.length && route.s[i] < van) i++;
    ctx.beginPath(); const u = (van - route.s[i - 1]) / (route.s[i] - route.s[i - 1] || 1), a = route.lijn[i - 1], b = route.lijn[i] || a; ctx.moveTo(meng(a[0], b[0], u), meng(a[1], b[1], u));
    for (; i < route.s.length && route.s[i - 1] < tot && route.s[i - 1] < route.eind; i++) ctx.lineTo(...route.lijn[i]);
    ctx.strokeStyle = '#08131f'; ctx.lineWidth = (dik + 8) / S; ctx.stroke(); ctx.strokeStyle = '#4aa8ff'; ctx.lineWidth = (dik + 4) / S; ctx.stroke();
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const vlag = keus || route?.doel; if (vlag) { const [x, y] = scherm(...vlag); ctx.fillStyle = '#f1f5fa'; ctx.strokeStyle = '#08131f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.stroke(); }
  ctx.textBaseline = 'middle'; const vol = []; teken.plaatsen = [];
  if (S > .035) { ctx.textAlign = 'center'; ctx.font = '700 12px system-ui'; for (let i = 0; i < plaatsen.length; i++) { const p = plaatsen[i]; if (Math.abs(p[2] - zicht.x) > R || Math.abs(p[3] - zicht.z) > R) continue; const [x, y] = scherm(p[2], p[3]); if (x < 0 || y < 0 || x > W || y > H) continue; teken.plaatsen.push([x, y, i]); ctx.beginPath(); ctx.roundRect(x - 10, y - 10, 20, 20, 6); ctx.fillStyle = p[0] ? '#ffc44d' : '#4aa8ff'; ctx.strokeStyle = '#08131f'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill(); ctx.fillStyle = '#08131f'; ctx.fillText(p[0] ? 'T' : 'P', x, y + 1); } ctx.textAlign = 'left'; }
  ctx.font = '600 14px system-ui';
  for (const [naam, x, z, groot] of steden) { if (!groot && S < .012) continue; const [a, b] = scherm(x, z); if (a < -60 || b < -20 || a > W + 20 || b > H + 20) continue; const r = [a - 4, b - 11, a + 14 + ctx.measureText(naam).width, b + 11]; if (vol.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; vol.push(r); ctx.fillStyle = '#f1f5fa'; ctx.beginPath(); ctx.arc(a, b, 3, 0, 7); ctx.fill(); ctx.strokeStyle = '#0e141c'; ctx.lineWidth = 4; ctx.strokeText(naam, a + 9, b); ctx.fillText(naam, a + 9, b); }
  if (t) { const [x, y] = scherm(t.x, t.z); ctx.translate(x, y); ctx.rotate(zicht.k - t.k); ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(13, 15); ctx.lineTo(0, 8); ctx.lineTo(-13, 15); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#08131f'; ctx.lineWidth = 4; ctx.stroke(); ctx.fill(); }
  if (pos.length && nu - laatste > 4000) { pos = []; meld('Ik hoor niets van je pc.', true); }
}

// --- scherm ---
const afstand = d => d >= 950 ? (d / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' km' : Math.max(0, Math.round(d / 10) * 10) + ' m';
function meters(m) {
  $('v').textContent = m.v; $('max').hidden = !m.max; $('max').textContent = m.max; $('meters').classList.toggle('hard', m.max > 0 && m.v > m.max + 3);
  $('brandstof').hidden = !m.tank; $('liter').textContent = `${m.b} liter`; const d = m.tank ? m.b / m.tank : 0; $('peil').style.width = d * 100 + '%'; $('brandstof').classList.toggle('leeg', d < .15);
}
function actie() {
  const a = gids.actie; $('actie').hidden = false; $('pijl').setAttribute('d', PIJL[a?.soort] || PIJL.recht);
  $('over').textContent = a ? afstand(gids.over) : gids.terrein ? 'Terrein' : 'Rechtdoor'; $('wat').textContent = !a ? gids.terrein ? 'Rijd naar de weg' : 'Volg de weg' : a.soort === 'rotonde' ? `Rotonde, ${a.afslag}e afslag` : a.naar ? `${a.soort === 'boot' ? 'Boot' : 'Trein'} naar ${a.naar}` : WAT[a.soort];
  $('rest').textContent = route?.tussen ? `Nog ${afstand(gids.rest)} tot ${route.tussen === 'tank' ? 'tanken' : 'rusten'}` : route?.rondje ? `Nog ${afstand(gids.rest)} in dit rondje` : `Nog ${afstand(gids.rest)}`;
}
const melden = { vast: false, klok: 0 };
function meld(t, vast = false) { clearTimeout(melden.klok); $('melding').textContent = t; $('melding').hidden = false; melden.vast = vast; if (!vast) melden.klok = setTimeout(stilte, 6000); }
function stilte() { $('melding').hidden = true; melden.vast = false; }

const synth = window.speechSynthesis, STEM = { nl: { code: 'nl-NL', naam: 'Nederlandse stem', proef: 'Nederlandse stem.' }, en: { code: 'en-GB', naam: 'Engelse stem', proef: 'English voice.' } };
synth?.getVoices(); // Safari laadt de lijst pas na de eerste keer vragen
// De mooiste stem die op de telefoon staat. Grapstemmen zoals "Bells" horen op iPhone ook bij Engels, dus die slaan we over.
function kiesStem(t) {
  const c = STEM[t].code, l = synth.getVoices().filter(v => v.lang.replace('_', '-').slice(0, 2).toLowerCase() === t), punt = v => (v.lang.replace('_', '-') === c ? 4 : 0) + (/enhanced|premium|verbeterd/i.test(v.name + v.voiceURI) ? 2 : 0) + (/daniel|kate|serena|xander|ellen|claire|sonia|ryan/i.test(v.name) ? 1 : 0) - (/eloquence|speech\.synthesis\.voice/i.test(v.voiceURI) ? 9 : 0);
  return l.sort((a, b) => punt(b) - punt(a))[0] || null;
}
function zeg(z, spoed = true) { const t = typeof z === 'string' ? z : z[taal]; if (taal === 'uit' || !synth || !t) return; if (spoed) synth.cancel(); const u = new SpeechSynthesisUtterance(t), v = kiesStem(taal); u.lang = STEM[taal].code; if (v) u.voice = v; synth.speak(u); }
const toonStem = () => { $('stem').className = taal; $('taal').textContent = taal.toUpperCase(); $('stem').setAttribute('aria-label', (STEM[taal]?.naam || 'Stem uit') + '. Tik om te wisselen.'); }; toonStem();
let lamp; const wakker = async () => { try { if (document.visibilityState === 'visible') lamp = await navigator.wakeLock?.request('screen'); } catch {} };

$('start').onclick = async () => {
  zeg({ nl: 'Goede reis.', en: 'Have a good trip.' }); wakker(); document.addEventListener('visibilitychange', wakker);
  try { await sleutels(); } catch (e) { $('uitleg').textContent = e.message; return; }
  $('begin').hidden = true; meld('Verbinden met je pc.', true); verbind();
  const eu = await (await fetch('europa.json')).json(); const p = new Path2D(); for (const l of eu) for (const r of l.ringen) { for (let i = 0; i < r.length; i += 2) i ? p.lineTo(r[i], r[i + 1]) : p.moveTo(r[0], r[1]); p.closePath(); } europa = p;
};
$('stem').onclick = () => { taal = { nl: 'en', en: 'uit', uit: 'nl' }[taal]; localStorage.stem = taal; toonStem(); if (taal === 'uit') synth?.cancel(); else zeg(STEM[taal].proef); };
$('volg').onclick = () => { zicht.volg = true; $('volg').classList.remove('los'); };
$('rondje').onclick = () => stuur({ t: 'rondje' }); $('stop').onclick = () => stuur({ t: 'stop' });
const NAAM = p => p[0] && p[1] ? 'Tanken en rusten' : p[0] ? 'Tanken' : 'Rustplaats';
function toonBuurt(l) {
  $('lijstleeg').hidden = l.length > 0; $('lijstleeg').textContent = pos.length ? 'Ik vind hier niets in de buurt.' : 'Ik zie je truck nog niet.';
  $('lijstrij').replaceChildren(...l.map(x => {
    const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('i'), n = document.createElement('span'), a = document.createElement('b');
    b.type = 'button'; t.className = x.tank ? 'teken' : 'teken rust'; t.textContent = x.tank ? 'T' : 'P'; t.ariaHidden = 'true'; n.textContent = NAAM([x.tank, x.rust]); a.textContent = afstand(x.af); b.append(t, n, a); li.append(b);
    b.onclick = () => { $('lijst').hidden = true; stuur({ t: 'plaats', i: x.i }); }; return li;
  }));
  $('lijst').hidden = false;
}
$('buurt').onclick = () => { if ($('lijst').hidden) stuur({ t: 'buurt' }); else $('lijst').hidden = true; }; $('lijstweg').onclick = () => { $('lijst').hidden = true; };
let lading = null, naarLading = false, plaats = null;
const toonLading = () => { const b = $('lading'), zien = !!lading && !route?.lading && !route?.tussen && !keus; b.hidden = !zien; document.body.classList.toggle('lading', zien); metersBoven = $('meters').offsetTop; if (lading) { b.firstElementChild.textContent = lading.ophalen ? 'Lading ophalen' : 'Naar je lading'; b.lastElementChild.textContent = `${lading.bedrijf}, ${lading.stad}`; } };
$('lading').onclick = () => { kies([lading.x, lading.z]); naarLading = true; };
const kies = (k, p = null) => { keus = k; plaats = p; naarLading = false; $('waar').textContent = p === null ? 'Hierheen' : NAAM(plaatsen[p]); $('rood').hidden = p !== null; $('direct').textContent = p === null ? 'Snelste' : 'Ga erheen'; toonLading(); $('keus').hidden = !k; $('rondje').hidden = !!k || !!route; $('bezig').hidden = !!k || !route; };
$('nee').onclick = () => kies(null); for (const [i, rood] of [['rood', true], ['direct', false]]) $(i).onclick = () => { const k = keus, l = naarLading, p = plaats; kies(null); if (p !== null) stuur({ t: 'plaats', i: p }); else if (k && l) stuur({ t: 'lading', rood }); else if (k) stuur({ t: 'naar', x: k[0], z: k[1], rood }); };

// Slepen, knijpen, en lang genoeg stil tikken om een plek te kiezen.
const V = new Map(); let bewogen = 0;
doek.addEventListener('pointerdown', e => { doek.setPointerCapture(e.pointerId); V.set(e.pointerId, [e.clientX, e.clientY]); if (V.size === 1) bewogen = 0; else bewogen = 99; });
doek.addEventListener('pointermove', e => {
  const o = V.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY]; bewogen += Math.hypot(n[0] - o[0], n[1] - o[1]); if (bewogen < 10) return;
  if (zicht.volg) { zicht.volg = false; const t = truck(performance.now()); if (t) { const liggend = W > H, [x, z] = teken.naar(liggend ? W * .58 : W / 2, H / 2); zicht.x = x; zicht.z = z; } $('volg').classList.add('los'); }
  const a = teken.naar(...o), b = teken.naar(...n), d = V.size === 2 ? .5 : 1; zicht.x -= (b[0] - a[0]) * d; zicht.z -= (b[1] - a[1]) * d;
  if (V.size === 2) { const [, p] = [...V].find(([i]) => i !== e.pointerId), l = q => Math.hypot(q[0] - p[0], q[1] - p[1]); zicht.s = Math.min(2, Math.max(.0025, zicht.s * l(n) / (l(o) || 1))); }
  V.set(e.pointerId, n);
});
doek.addEventListener('pointerup', e => { if (V.size === 1 && bewogen < 10 && vorm) { const p = teken.plaatsen?.find(q => Math.hypot(q[0] - e.clientX, q[1] - e.clientY) < 24); $('lijst').hidden = true; p ? kies(plaatsen[p[2]].slice(2), p[2]) : kies(teken.naar(e.clientX, e.clientY)); } V.delete(e.pointerId); });
doek.addEventListener('pointercancel', e => V.delete(e.pointerId));
doek.addEventListener('wheel', e => { zicht.volg = false; $('volg').classList.add('los'); zicht.s = Math.min(2, Math.max(.0025, zicht.s * Math.exp(-e.deltaY * .0015))); }, { passive: true });
requestAnimationFrame(teken);
