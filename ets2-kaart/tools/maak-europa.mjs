// Maakt public/europa.json: landgrenzen in spelcoördinaten, voor de achtergrond en om wegen bij een land in te delen.
// Gebruik: npm pack world-atlas@2, uitpakken, en dan: node tools/maak-europa.mjs <pad>/countries-50m.json
// Grenzen: Natural Earth (publiek domein), via world-atlas.
import fs from 'node:fs';
const topo = JSON.parse(fs.readFileSync(process.argv[2])), { scale: s, translate: o } = topo.transform;
const bogen = topo.arcs.map(a => { let x = 0, y = 0; return a.map(p => [(x += p[0]) * s[0] + o[0], (y += p[1]) * s[1] + o[1]]); });

// Zelfde Lambert-projectie als in def/climate van het spel: parallellen 37 en 65, oorsprong 50 N 15 O.
const r = Math.PI / 180, t = p => Math.tan(Math.PI / 4 + p / 2), p1 = 37 * r, p2 = 65 * r;
const n = Math.log(Math.cos(p1) / Math.cos(p2)) / Math.log(t(p2) / t(p1)), F = Math.cos(p1) * t(p1) ** n / n, rho = b => F / t(b) ** n;
const AANPASSING = { uk: [1.3783, 10143, 1.3527, 1713], iceland: [1.0171, -264, 1.071, 6591] }; // gepast op bekende steden
function spel([lon, lat], land) {
  const a = n * (lon - 15) * r, q = rho(lat * r);
  let x = 16660 + q * Math.sin(a) / (r * 1.729241463e-4), z = 4150 - (rho(50 * r) - q * Math.cos(a)) / (r * 1.71570875e-4);
  const k = AANPASSING[land]; if (k) { x = x * k[0] + k[1]; z = z * k[2] + k[3]; }
  return [Math.round(x / 10) * 10, Math.round(z / 10) * 10];
}
const LANDEN = { 'United Kingdom': 'uk', Ireland: '', Iceland: 'iceland', France: 'france', Spain: 'spain', Portugal: 'portugal', Andorra: '', Belgium: 'belgium', Netherlands: 'netherlands', Luxembourg: 'luxembourg', Germany: 'germany', Switzerland: 'switzerland', Liechtenstein: '', Austria: 'austria', Italy: 'italy', 'San Marino': '', Denmark: 'denmark', Norway: 'norway', Sweden: 'sweden', Finland: 'finland', Estonia: 'estonia', Latvia: 'latvia', Lithuania: 'lithuania', Russia: 'russia', Poland: 'poland', Czechia: 'czech', Slovakia: 'slovakia', Hungary: 'hungary', Slovenia: 'slovenia', Croatia: 'croatia', 'Bosnia and Herz.': 'bosnia', Serbia: 'serbia', Montenegro: 'montenegro', Kosovo: 'kosovo', Albania: 'albania', Macedonia: 'macedonia', 'North Macedonia': 'macedonia', Greece: 'greece', Bulgaria: 'bulgaria', Romania: 'romania', Turkey: 'turkey', Moldova: '', Ukraine: '', Belarus: '', Morocco: '', Algeria: '', Tunisia: '', Cyprus: '', 'N. Cyprus': '', Malta: '' };
const uit = [], gezien = new Set();
for (const g of topo.objects.countries.geometries) {
  const naam = g.properties.name; if (!(naam in LANDEN)) continue; gezien.add(naam);
  const ringen = [];
  for (const veelhoek of g.type === 'Polygon' ? [g.arcs] : g.arcs) for (const ring of veelhoek) {
    const ll = ring.flatMap((i, k) => { const b = i < 0 ? bogen[~i].slice().reverse() : bogen[i]; return k ? b.slice(1) : b; });
    if (!ll.some(([a, b]) => a > -26 && a < 46 && b > 33 && b < 72)) continue;
    const p = ll.map(([a, b]) => spel([Math.max(-30, Math.min(60, a < -100 ? 60 : a)), Math.max(26, Math.min(74, b))], LANDEN[naam])).filter((v, i, l) => !i || v[0] !== l[i - 1][0] || v[1] !== l[i - 1][1]);
    if (p.length > 3) ringen.push(p.flat());
  }
  uit.push({ land: LANDEN[naam], ringen });
}
const mist = Object.keys(LANDEN).filter(k => !gezien.has(k)); if (mist.length) console.log('niet gevonden:', mist.join(', '));
fs.writeFileSync(new URL('../public/europa.json', import.meta.url), JSON.stringify(uit));
console.log(uit.length, 'landen,', uit.reduce((a, l) => a + l.ringen.reduce((b, q) => b + q.length / 2, 0), 0), 'punten');
