'use strict';
const $ = id => document.getElementById(id), doek = $('kaart'), ctx = doek.getContext('2d');
const KLEUR = { zee: '#0e141c', land: '#1a2431', rand: '#33435a', 0: '#ff6a5c', 1: '#6f8299', 2: '#3ddc97', stad: '#e9eef5' };
const VAK = 6000, GROOT = new Set(['London', 'Paris', 'Berlin', 'Madrid', 'Lisboa', 'Roma', 'Wien', 'Warszawa', 'Oslo', 'Stockholm', 'Helsinki', 'København', 'Amsterdam', 'Brussel', 'Budapest', 'Praha', 'București', 'Reykjavík', 'Edinburgh', 'Tallinn', 'Rīga', 'Vilnius', 'İstanbul', 'Zagreb', 'Milano', 'Barcelona', 'Marseille', 'Hamburg', 'München', 'Bergen', 'Tromsø', 'Sevilla', 'Napoli', 'Gdańsk', 'Bordeaux', 'athens', 'sofia', 'beograd', 'petersburg']);
const procent = (v, n = 1) => (v * 100).toLocaleString('nl-NL', { minimumFractionDigits: n, maximumFractionDigits: n }) + '%';
let vorm, soort, steden, europa, stand, vakken = new Map(), gekozen = null, live;
const zicht = { x: 0, z: 0, s: 0.005 }; // midden in spelcoördinaten, schaal in pixels per meter

const haal = async (u, wat = 'json') => { const r = await fetch(u); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fout || 'Er ging iets mis.'); return r[wat](); };
const q = () => '?profiel=' + encodeURIComponent(stand?.profiel ?? localStorage.profiel ?? '');

async function begin() {
  for (;;) {
    const s = await haal('/api/start');
    if (s.fout) throw new Error(s.fout);
    $('ladenbalk').style.width = s.stap / s.totaal * 100 + '%';
    if (s.klaar) break;
    await new Promise(r => setTimeout(r, 500));
  }
  const [v, k, st, eu] = await Promise.all([haal('/api/vorm', 'arrayBuffer'), haal('/api/soort', 'arrayBuffer'), haal('/api/steden'), haal('/europa.json')]);
  vorm = new Float32Array(v); soort = new Uint8Array(k);
  // Namen in een ander schrift zijn lastig te lezen; dan gebruiken we de naam die het spel intern heeft.
  steden = st.map(s => ({ ...s, naam: /\p{Script=Cyrillic}|\p{Script=Greek}/u.test(s.naam) ? s.id[0].toUpperCase() + s.id.slice(1).replace(/_/g, ' ') : s.naam, groot: GROOT.has(s.naam) || GROOT.has(s.id) })).sort((a, b) => b.groot - a.groot);
  europa = new Path2D();
  for (const l of eu) for (const r of l.ringen) { for (let i = 0; i < r.length; i += 2) i ? europa.lineTo(r[i], r[i + 1]) : europa.moveTo(r[0], r[1]); europa.closePath(); }
  await ververs(); heelEuropa(); $('laden').hidden = true;
}

async function ververs() {
  const s = await haal('/api/stand' + q());
  const b = atob(s.status); s.status = Uint8Array.from(b, c => c.charCodeAt(0));
  stand = s; bouw(); paneel(); teken(); luister();
}
function luister() {
  live?.close(); live = new EventSource('/api/live' + q() + '&tijd=' + stand.tijd);
  live.onmessage = () => ververs().catch(() => {});
}

// Wegen per vak bij elkaar, zodat alleen wat in beeld is getekend hoeft te worden.
function bouw() {
  vakken = new Map();
  for (let i = 0; i < stand.status.length; i++) {
    const a = vorm[i * 4], b = vorm[i * 4 + 1], c = vorm[i * 4 + 2], d = vorm[i * 4 + 3], vx = Math.floor(a / VAK), vz = Math.floor(b / VAK), key = vx + ',' + vz;
    let v = vakken.get(key); if (!v) vakken.set(key, v = { vx, vz, weg: [new Path2D(), new Path2D(), new Path2D()], punt: [[], [], []] });
    const t = stand.status[i];
    if (soort[i * 2]) v.punt[t].push(a, b); else { v.weg[t].moveTo(a, b); v.weg[t].lineTo(c, d); }
  }
}

const laag = document.createElement('canvas'), L = laag.getContext('2d'); let laagZicht, wacht, dpr = 1, W = 0, H = 0;
const naarX = x => (x - zicht.x) * zicht.s + W / 2, naarY = z => (z - zicht.z) * zicht.s + H / 2;
function scherp() {
  L.setTransform(1, 0, 0, 1, 0, 0); L.fillStyle = KLEUR.zee; L.fillRect(0, 0, laag.width, laag.height);
  const s = zicht.s * dpr; L.setTransform(s, 0, 0, s, (W / 2 - zicht.x * zicht.s) * dpr, (H / 2 - zicht.z * zicht.s) * dpr);
  L.lineJoin = L.lineCap = 'round';
  L.fillStyle = KLEUR.land; L.fill(europa, 'evenodd'); L.strokeStyle = KLEUR.rand; L.lineWidth = 1 / zicht.s; L.stroke(europa);
  const hw = W / 2 / zicht.s + 2000, hh = H / 2 / zicht.s + 2000;
  const zien = [...vakken.values()].filter(v => (v.vx + 1) * VAK > zicht.x - hw && v.vx * VAK < zicht.x + hw && (v.vz + 1) * VAK > zicht.z - hh && v.vz * VAK < zicht.z + hh);
  const dik = Math.min(4, Math.max(1, 1 + Math.log2(zicht.s / 0.006) * .55));
  for (const t of $('alleen').checked ? [0] : [1, 0, 2]) {
    L.strokeStyle = L.fillStyle = KLEUR[t]; L.lineWidth = dik * (t === 1 ? .85 : t === 2 ? 1.35 : 1.05) / zicht.s;
    for (const v of zien) L.stroke(v.weg[t]);
    if (zicht.s > 0.02) { const r = dik * .8 / zicht.s; L.beginPath(); for (const v of zien) for (let i = 0; i < v.punt[t].length; i += 2) { const x = v.punt[t][i], z = v.punt[t][i + 1]; L.moveTo(x + r, z); L.arc(x, z, r, 0, 7); } L.fill(); }
  }
  laagZicht = { ...zicht };
}
function namen() {
  const vol = []; ctx.font = '600 13px system-ui,"Segoe UI",sans-serif'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const s of steden) {
    if (!s.groot && zicht.s < 0.009) continue;
    const x = naarX(s.x), y = naarY(s.z); if (x < -80 || y < -20 || x > W + 20 || y > H + 20) continue;
    const b = [x - 5, y - 10, x + 12 + ctx.measureText(s.naam).width, y + 10];
    if (vol.some(v => b[0] < v[2] && b[2] > v[0] && b[1] < v[3] && b[3] > v[1])) continue;
    vol.push(b);
    ctx.fillStyle = KLEUR.stad; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
    ctx.strokeStyle = KLEUR.zee; ctx.lineWidth = 4; ctx.strokeText(s.naam, x + 8, y); ctx.fillText(s.naam, x + 8, y);
  }
}
let gepland = false;
// Tijdens slepen schuift het vorige beeld mee; zodra je stopt, wordt het scherp getekend.
function teken(meteen = true) {
  if (meteen) laagZicht = null;
  clearTimeout(wacht); if (!meteen) wacht = setTimeout(() => teken(), 90);
  if (gepland) return; gepland = true;
  requestAnimationFrame(() => {
    gepland = false; if (!stand) return;
    const n = devicePixelRatio || 1, w = doek.clientWidth, h = doek.clientHeight;
    if (n !== dpr || w !== W || h !== H) { dpr = n; W = w; H = h; for (const c of [doek, laag]) { c.width = W * dpr; c.height = H * dpr; } laagZicht = null; }
    if (!laagZicht) scherp();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = KLEUR.zee; ctx.fillRect(0, 0, W, H);
    const k = zicht.s / laagZicht.s;
    ctx.drawImage(laag, naarX(laagZicht.x) - W / 2 * k, naarY(laagZicht.z) - H / 2 * k, W * k, H * k);
    namen();
  });
}

function pas(a, b, c, d) {
  zicht.x = (a + b) / 2; zicht.z = (c + d) / 2;
  zicht.s = Math.min(.5, .92 * Math.min(doek.clientWidth / (b - a || 1), doek.clientHeight / (d - c || 1))); teken();
}
function omvang(land) {
  const g = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < stand.status.length; i++) if (land === null || soort[i * 2 + 1] === land) { const x = vorm[i * 4], z = vorm[i * 4 + 1]; if (x < -120000) continue; if (x < g[0]) g[0] = x; if (x > g[1]) g[1] = x; if (z < g[2]) g[2] = z; if (z > g[3]) g[3] = z; }
  return g;
}
function heelEuropa() { gekozen = null; pas(...omvang(null)); paneel(); }

function paneel() {
  const s = stand, tot = s.landen.reduce((a, l) => a + l.totaal, 0), deel = s.deel ?? s.landen.reduce((a, l) => a + l.gehad, 0) / tot;
  $('deel').textContent = procent(deel, 2); $('balk').style.width = deel * 100 + '%';
  $('erbij').textContent = s.erbij >= 0.00005 ? `+${procent(s.erbij, 2)} vandaag` : 'Vandaag nog niets nieuws';
  document.title = `${procent(deel, 2)} · ETS2-kaart`;
  $('profielvak').hidden = s.profielen.length < 2;
  $('profiel').replaceChildren(...s.profielen.map(p => new Option(p.naam, p.id, false, p.id === s.profiel)));
  $('tijd').textContent = `Laatste save: ${new Date(s.tijd).toLocaleString('nl-NL', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}. De kaart werkt zichzelf bij als het spel opslaat.`;
  const r = s.landen.map((l, i) => ({ ...l, i, d: l.totaal ? l.gehad / l.totaal : 0 })).filter(l => l.totaal > 1000);
  const hoe = { mis: (a, b) => b.totaal - b.gehad - a.totaal + a.gehad, bijna: (a, b) => b.d - a.d, naam: (a, b) => a.naam.localeCompare(b.naam, 'nl') }[$('volgorde').value];
  const actief = document.activeElement?.dataset?.land;
  $('landen').replaceChildren(...r.sort(hoe).map(l => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), p = document.createElement('b'), k = document.createElement('div'), v = document.createElement('i');
    b.type = 'button'; b.dataset.land = l.i; b.setAttribute('aria-pressed', gekozen === l.i); if (l.d > .9995) b.className = 'klaar';
    n.textContent = l.naam; p.textContent = procent(l.d, 0); k.className = 'balk'; v.style.width = l.d * 100 + '%'; k.append(v); b.append(n, p, k); li.append(b);
    b.onclick = () => { if (gekozen === l.i) return heelEuropa(); gekozen = l.i; pas(...omvang(l.i)); paneel(); };
    return li;
  }));
  if (actief) document.querySelector(`[data-land="${actief}"]`)?.focus();
}

const zoom = (f, x = W / 2, y = H / 2) => {
  const s = Math.min(1.5, Math.max(.002, zicht.s * f)), px = zicht.x + (x - W / 2) / zicht.s, pz = zicht.z + (y - H / 2) / zicht.s;
  zicht.s = s; zicht.x = px - (x - W / 2) / s; zicht.z = pz - (y - H / 2) / s; teken(false);
};
const plek = e => { const r = doek.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
doek.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 30 : 1) * .0015), ...plek(e)); }, { passive: false });
const vingers = new Map();
doek.addEventListener('pointerdown', e => { doek.setPointerCapture(e.pointerId); vingers.set(e.pointerId, plek(e)); });
doek.addEventListener('pointermove', e => {
  const oud = vingers.get(e.pointerId); if (!oud) return; const nu = plek(e);
  if (vingers.size === 2) { const [, ander] = [...vingers].find(([k]) => k !== e.pointerId), af = p => Math.hypot(p[0] - ander[0], p[1] - ander[1]); zoom(af(nu) / (af(oud) || 1), (nu[0] + ander[0]) / 2, (nu[1] + ander[1]) / 2); }
  const deel = vingers.size === 2 ? 2 : 1; zicht.x -= (nu[0] - oud[0]) / zicht.s / deel; zicht.z -= (nu[1] - oud[1]) / zicht.s / deel;
  vingers.set(e.pointerId, nu); teken(false);
});
for (const n of ['pointerup', 'pointercancel']) doek.addEventListener(n, e => vingers.delete(e.pointerId));
doek.addEventListener('keydown', e => {
  const stap = 80 / zicht.s, d = { ArrowLeft: [-stap, 0], ArrowRight: [stap, 0], ArrowUp: [0, -stap], ArrowDown: [0, stap] }[e.key];
  if (d) { zicht.x += d[0]; zicht.z += d[1]; teken(false); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else return; e.preventDefault();
});
addEventListener('resize', () => teken());
$('alleen').onchange = () => teken(); $('volgorde').onchange = paneel; $('heel').onclick = heelEuropa;
$('profiel').onchange = e => { localStorage.profiel = e.target.value; stand.profiel = e.target.value; ververs().catch(toonFout); };
// Koppelen met de telefoon
let koppelKlok;
async function koppel() {
  const t = await haal('/api/telefoon').catch(() => ({ link: null }));
  $('koppeltekst').textContent = t.link ? 'Scan de code met de camera van je telefoon. Deel hem niet: wie de code heeft, ziet waar je rijdt.' : 'De telefoon is nog niet ingesteld.';
  if (t.link && $('qr').dataset.link !== t.link) { const c = qrcode(0, 'M'); c.addData(t.link); c.make(); $('qr').innerHTML = c.createSvgTag({ scalable: true, margin: 0 }); $('qr').dataset.link = t.link; }
  $('koppelstaat').textContent = !t.link ? '' : !t.telefoons ? 'Nog geen telefoon verbonden.' : t.truck ? 'Telefoon verbonden, truck gevonden.' : 'Telefoon verbonden. Ik zoek je truck.';
}
$('telefoon').onclick = () => { $('koppel').showModal(); koppel(); koppelKlok = setInterval(koppel, 2000); }; $('koppel').onclose = () => clearInterval(koppelKlok);
function toonFout(e) { $('laden').hidden = false; $('laden').classList.add('fout'); document.querySelector('#laden h1').textContent = 'Dat lukte niet'; $('ladentekst').textContent = e.message; }
begin().catch(toonFout);
