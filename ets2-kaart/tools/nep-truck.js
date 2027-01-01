'use strict';
// Een nagemaakte truck voor proefritten zonder het spel: start de server met --proef=x,z en hij rijdt de route.
// Met --proef=x,z,1,stad,bedrijf krijgt hij na 5 seconden ook een lading (namen zoals het spel ze intern gebruikt).
function volg(meld, dash, waar) {
  const w = waar.split(','), [x0, z0, factor = 1] = w.slice(0, 3).map(Number), sinds = Date.now();
  const lading = w[4] ? { wat: 'Kaas', geladen: true, naar: { stadId: w[3], stad: w[3], bedrijfId: w[4], bedrijf: w[4] }, van: { stadId: '', bedrijfId: '' } } : null; let hier = { x: x0, z: z0, koers: 0 }, v = 0, liters = 400, begonnen = false;
  const klok = setInterval(() => {
    const g = dash.gids, net = dash.net; if (!begonnen) { const q = net.bij(hier.x, hier.z, null, 3000)[0], p = net.punten(q.e); hier = { x: p[q.i - 1][0], z: p[q.i - 1][1], koers: q.koers }; begonnen = true; }
    const over = g?.r.acties.find(a => a.bij > g.langs - 5)?.bij - g?.langs, wil = !g ? 0 : over < 90 ? 9 : 23; v += Math.max(-1.2, Math.min(.8, wil - v)); liters -= v * .00008;
    if (g) { const r = g.r, s = Math.min(r.s.at(-1), g.langs + v * .2 * factor); let i = 1; while (i < r.s.length - 1 && r.s[i] < s) i++; const a = r.lijn[i - 1], b = r.lijn[i], t = Math.min(1, (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1)); hier = { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, koers: Math.atan2(a[0] - b[0], a[1] - b[1]) }; }
    meld({ pauze: false, ...hier, snelheid: v, max: 80 / 3.6, brandstof: liters, tank: 800, bereik: 1200, lading: Date.now() - sinds > 5000 ? lading : null });
  }, 200);
  return () => clearInterval(klok);
}
module.exports = { volg };
