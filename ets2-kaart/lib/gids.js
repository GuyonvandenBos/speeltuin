'use strict';
// Volgt je plek op de route en bepaalt wat er gezegd moet worden. Alle afstanden zijn meters zoals je ze rijdt.
const { opLijn, hoek } = require('./route');
const RANG = ['', 'eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende'];
const wat = a => ({ links: 'linksaf', rechts: 'rechtsaf', 'links aanhouden': 'links aanhouden', 'rechts aanhouden': 'rechts aanhouden', keren: 'omkeren', rotonde: `op de rotonde de ${RANG[a.afslag] || a.afslag + 'e'} afslag nemen` })[a.soort];
const nu = a => ({ links: 'Ga hier linksaf.', rechts: 'Ga hier rechtsaf.', 'links aanhouden': 'Houd hier links aan.', 'rechts aanhouden': 'Houd hier rechts aan.', keren: 'Keer hier om.', rotonde: `Neem de ${RANG[a.afslag] || a.afslag + 'e'} afslag.` })[a.soort];
const meters = d => d >= 950 ? `${(Math.round(d / 100) / 10).toLocaleString('nl-NL')} kilometer` : `${Math.max(50, Math.round(d / 50) * 50)} meter`;

class Gids {
  constructor(route) { this.r = route; this.i = 1; this.langs = route.begin; this.gezegd = new Set(); this.mis = 0; }
  // Geeft { langs, af, weg, klaar, actie, over, rest, zeg }.
  stap({ x, z, koers, snelheid }, dt = .2) {
    const r = this.r, van = Math.max(0, this.i - 8), tot = Math.min(r.lijn.length, this.i + 60);
    const q = opLijn(r.lijn.slice(van, tot), x, z);
    if (q.af < 35) { this.i = van + q.i; this.langs = r.s[van] + q.langs; }
    const fout = q.af > 45 || (q.af > 18 && snelheid > 3 && Math.abs(hoek(q.koers - koers)) > 1);
    this.mis = fout ? this.mis + dt : 0;
    const k = r.acties.findIndex(a => a.bij > this.langs - 8), a = r.acties[k], over = a ? a.bij - this.langs : null, rest = r.eind - this.langs;
    const uit = { langs: this.langs, af: q.af, weg: this.mis > 2.5, klaar: rest < 25, actie: a || null, over, rest, zeg: null };
    const zeg = (sleutel, t) => { if (!this.gezegd.has(sleutel)) { this.gezegd.add(sleutel); uit.zeg = t; } };
    if (uit.klaar) zeg('eind', 'Je bent er.');
    else if (a && !fout) {
      const dicht = Math.max(35, snelheid * 4), ver = Math.max(220, snelheid * 15), b = r.acties[k + 1];
      if (over < dicht) { this.gezegd.add('v' + k); zeg('n' + k, nu(a) + (b && b.bij - a.bij < 130 ? ` Daarna ${wat(b)}.` : '')); }
      else if (over < ver && over > dicht * 1.6) zeg('v' + k, `Over ${meters(over)} ${wat(a)}.`);
    }
    return uit;
  }
}
module.exports = { Gids, wat, meters };
