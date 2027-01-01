'use strict';
// Deelt wegen in bij een land. Het spel slaat dat zelf niet op, dus dit is een schatting:
// dicht bij een stad telt het land van die stad, anders de landgrens, anders de dichtstbijzijnde stad.
const BIJ_STAD = 2500;
const NAMEN = { uk: 'Verenigd Koninkrijk', france: 'Frankrijk', turkey: 'Turkije', montenegro: 'Montenegro', switzerland: 'Zwitserland', slovakia: 'Slowakije', macedonia: 'Noord-Macedonië', luxembourg: 'Luxemburg', czech: 'Tsjechië', hungary: 'Hongarije', netherlands: 'Nederland', bulgaria: 'Bulgarije', bosnia: 'Bosnië en Herzegovina', norway: 'Noorwegen', kosovo: 'Kosovo', finland: 'Finland', austria: 'Oostenrijk', latvia: 'Letland', germany: 'Duitsland', sweden: 'Zweden', poland: 'Polen', serbia: 'Servië', italy: 'Italië', portugal: 'Portugal', x_land: 'Winterland', greece: 'Griekenland', albania: 'Albanië', slovenia: 'Slovenië', spain: 'Spanje', romania: 'Roemenië', russia: 'Rusland', estonia: 'Estland', croatia: 'Kroatië', iceland: 'IJsland', belgium: 'België', lithuania: 'Litouwen', denmark: 'Denemarken' };

function inRing(r, x, z) {
  let in_ = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) in_ = !in_;
  return in_;
}
function maakIndeler(europa, steden) {
  const vakken = europa.filter(l => l.land).map(l => ({ land: l.land, ringen: l.ringen.map(r => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]); }
    return { r, a, b, c, d };
  }) }));
  const grens = (x, z) => vakken.find(v => v.ringen.reduce((n, q) => n + (x >= q.a && x <= q.b && z >= q.c && z <= q.d && inRing(q.r, x, z) ? 1 : 0), 0) % 2)?.land;
  const landen = new Set(steden.map(s => s.land));
  const indeel = (x, z) => {
    let best = null, af = Infinity;
    for (const s of steden) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < af) { af = d; best = s; } }
    if (!best) return grens(x, z) || '';
    if (af < BIJ_STAD ** 2) return best.land;
    const g = grens(x, z); return g && landen.has(g) ? g : best.land;
  };
  return { indeel, grens };
}
module.exports = { maakIndeler, NAMEN };
