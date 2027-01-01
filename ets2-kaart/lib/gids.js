'use strict';
// Volgt je plek op de route en bepaalt wat er gezegd moet worden. Alle afstanden zijn meters zoals je ze rijdt.
const { opLijn, hoek } = require('./route');
// Elke zin bestaat in het Nederlands en het Engels; de telefoon kiest welke hij uitspreekt.
const RANG = { nl: ['', 'eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende'], en: ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'] };
const rang = (t, n) => RANG[t][n] || (t === 'nl' ? n + 'e' : n + 'th');
const STRAKS = {
  nl: a => ({ links: 'linksaf', rechts: 'rechtsaf', 'links aanhouden': 'links aanhouden', 'rechts aanhouden': 'rechts aanhouden', keren: 'omkeren', boot: `de boot naar ${a.naar} nemen`, trein: `de trein naar ${a.naar} nemen`, rotonde: `op de rotonde de ${rang('nl', a.afslag)} afslag nemen` })[a.soort],
  en: a => ({ links: 'turn left', rechts: 'turn right', 'links aanhouden': 'keep left', 'rechts aanhouden': 'keep right', keren: 'turn around', boot: `take the ferry to ${a.naar}`, trein: `take the train to ${a.naar}`, rotonde: `at the roundabout, take the ${rang('en', a.afslag)} exit` })[a.soort],
};
const HIER = {
  nl: a => ({ links: 'Ga hier linksaf.', rechts: 'Ga hier rechtsaf.', 'links aanhouden': 'Houd hier links aan.', 'rechts aanhouden': 'Houd hier rechts aan.', keren: 'Keer hier om.', boot: `Neem hier de boot naar ${a.naar}.`, trein: `Neem hier de trein naar ${a.naar}.`, rotonde: `Neem de ${rang('nl', a.afslag)} afslag.` })[a.soort],
  en: a => ({ links: 'Turn left.', rechts: 'Turn right.', 'links aanhouden': 'Keep left.', 'rechts aanhouden': 'Keep right.', keren: 'Turn around here.', boot: `Take the ferry to ${a.naar}.`, trein: `Take the train to ${a.naar}.`, rotonde: `Take the ${rang('en', a.afslag)} exit.` })[a.soort],
};
const AFSTAND = {
  nl: d => d >= 950 ? `${(Math.round(d / 100) / 10).toLocaleString('nl-NL')} kilometer` : `${Math.max(50, Math.round(d / 50) * 50)} meter`,
  en: d => d >= 950 ? `${Math.round(d / 100) / 10} ${Math.round(d / 100) === 10 ? 'kilometre' : 'kilometres'}` : `${Math.max(50, Math.round(d / 50) * 50)} metres`,
};
const ZIN = {
  tank: { nl: 'Hier kun je tanken.', en: 'You can refuel here.' }, rust: { nl: 'Hier kun je rusten.', en: 'You can rest here.' }, verder: { nl: 'We gaan weer verder.', en: "Let's continue." },
  eind: { nl: 'Je bent er.', en: 'You have arrived.' }, anders: { nl: 'Ik pas de route aan.', en: 'Rerouting.' }, keer: { nl: 'Keer om zodra dat kan.', en: 'Turn around when possible.' },
  rondje: { nl: 'We gaan onontdekte wegen zoeken.', en: "Let's find some undiscovered roads." }, klaar: { nl: 'De route is klaar.', en: 'Your route is ready.' },
  lading: (b, s) => ({ nl: `Je lading gaat naar ${b} in ${s}.`, en: `Your cargo goes to ${b} in ${s}.` }), ophalen: (b, s) => ({ nl: `Haal je lading op bij ${b} in ${s}.`, en: `Pick up your cargo at ${b} in ${s}.` }),
  hier: (a, b) => ({ nl: HIER.nl(a) + (b ? ` Daarna ${STRAKS.nl(b)}.` : ''), en: HIER.en(a) + (b ? ` Then ${STRAKS.en(b)}.` : '') }),
  straks: (d, a) => ({ nl: `Over ${AFSTAND.nl(d)} ${STRAKS.nl(a)}.`, en: `In ${AFSTAND.en(d)}, ${STRAKS.en(a)}.` }),
};

class Gids {
  constructor(route) { this.r = route; this.i = 1; this.langs = route.begin; this.gezegd = new Set(); this.mis = 0; }
  // Geeft { langs, af, weg, klaar, actie, over, rest, zeg }.
  stap({ x, z, koers, snelheid }, dt = .2) {
    const r = this.r, van = Math.max(0, this.i - 8), tot = Math.min(r.lijn.length, this.i + 60);
    const q = opLijn(r.lijn.slice(van, tot), x, z, koers), scheef = Math.abs(hoek(q.koers - koers));
    if (q.af < 35 && scheef < 2) { this.i = van + q.i; this.langs = r.s[van] + q.langs; }
    const fout = q.af > 45 || (snelheid > 3 && (q.af > 18 ? scheef > 1 : scheef > 2.4));
    this.mis = fout ? this.mis + dt : 0;
    const k = r.acties.findIndex(a => a.bij > this.langs - 8), a = r.acties[k], over = a ? a.bij - this.langs : null, rest = r.eind - this.langs;
    const strook = r.stroken?.find(x => x.bij > this.langs - 4), bijna = strook && strook.bij - this.langs < Math.max(350, snelheid * 16);
    const uit = { stroken: bijna ? strook.l : null, langs: this.langs, af: q.af, weg: this.mis > 2.5, klaar: rest < 25, actie: a || null, over, rest, zeg: null, spoed: false };
    const zeg = (sleutel, t) => { if (!this.gezegd.has(sleutel)) { this.gezegd.add(sleutel); uit.zeg = t; } };
    if (uit.klaar) zeg('eind', ZIN.eind);
    else if (a && !fout) {
      const dicht = Math.max(35, snelheid * 4), ver = Math.max(220, snelheid * 15), b = r.acties[k + 1];
      if (over < dicht) { this.gezegd.add('v' + k); uit.spoed = true; zeg('n' + k, ZIN.hier(a, b && b.bij - a.bij < 130 ? b : null)); }
      else if (over < ver && over > dicht * 1.6) zeg('v' + k, ZIN.straks(over, a));
    }
    return uit;
  }
}
module.exports = { Gids, ZIN };
