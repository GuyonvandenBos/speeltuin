'use strict';
// Het brein achter het telefoonscherm: volgt je truck, houdt de route bij en bepaalt wat er gezegd wordt.
const { Net, naarDoel, langsRood } = require('./route'), { Gids, ZIN } = require('./gids');
const r1 = v => Math.round(v * 10) / 10;

class Dash {
  // stuur(bericht) gaat naar de telefoon; index(nr) geeft het volgnummer van een stuk weg op de kaart.
  constructor({ net, stuur, index }) { this.haalNet = net; this.stuur = stuur; this.index = index; this.doel = null; this.gids = null; this.hier = null; this.laatst = 0; }
  get net() { return this.N ??= new Net(this.haalNet()); }
  // Nieuwe save van tijdstip `tijd`. Wat we daarvoor al groen maakten maar er niet in staat, telde dus toch niet.
  ontdekt(set, tijd = Infinity) {
    this.nrs ??= this.net.nrs.map(BigInt); this.gedacht ??= new Map(); this.hard ??= new Set();
    for (const [d, t] of this.gedacht) if (t < tijd - 3000) { if (!set.has(this.nrs[d])) this.hard.add(d); this.gedacht.delete(d); }
    this.mist = this.nrs.map((n, d) => !set.has(n) && !this.gedacht.has(d));
  }
  gemist = d => d >= 0 && !!this.mist?.[d];

  truck(t, nu = Date.now()) {
    if (!t) { if (this.hier) { this.hier = null; this.stuur({ t: 'geen' }); } return; }
    const dt = Math.min(1, (nu - this.laatst) / 1000); this.laatst = nu; this.hier = t;
    this.stuur({ t: 'pos', x: r1(t.x), z: r1(t.z), k: Math.round(t.koers * 1e3) / 1e3, v: Math.round(Math.abs(t.snelheid) * 3.6), max: Math.round(t.max * 3.6), b: Math.round(t.brandstof), tank: Math.round(t.tank), pauze: t.pauze });
    if (t.pauze) return;
    this.gehad(t, nu); if (!this.gids) return;
    const g = this.gids.stap(t, dt);
    this.stuur({ t: 'gids', s: r1(g.langs), over: g.over === null ? null : Math.round(g.over), actie: g.actie && { soort: g.actie.soort, afslag: g.actie.afslag }, rest: Math.max(0, Math.round(g.rest)) });
    if (g.zeg && !(g.klaar && this.doel.rondje)) this.zeg(g.zeg);
    if (g.klaar && !this.doel.rondje) return this.stop();
    if (nu - (this.gerekend || 0) < 5000) return;
    if (g.weg) { this.zeg(ZIN.anders); this.reken(nu); } else if (this.doel.rondje && g.rest < 1200) this.reken(nu);
  }
  // Wat je rijdt telt meteen mee, ook al slaat het spel maar af en toe op.
  gehad(t, nu) {
    if (!this.mist || Math.abs(t.snelheid) < 1) return;
    const i = [], op = this.hard.size ? this.net.bij(t.x, t.z, t.koers, 25)[0] : null, hier = op ? this.net.deel[op.e] : -1;
    for (const d of this.net.rond(t.x, t.z)) if (this.mist[d] && (d === hier || !this.hard.has(d))) { this.mist[d] = false; this.gedacht.set(d, nu); const k = this.index(this.net.nrs[d]); if (k !== undefined) i.push(k); }
    if (i.length) this.stuur({ t: 'gehad', i });
  }
  zeg(tekst) { this.stuur({ t: 'zeg', tekst }); }
  opdracht(m, nu = Date.now()) {
    if (m.t === 'naar' && Number.isFinite(m.x) && Number.isFinite(m.z)) this.doel = { x: m.x, z: m.z, rood: !!m.rood };
    else if (m.t === 'rondje') this.doel = { rondje: true };
    else if (m.t === 'stop') return this.stop();
    else return;
    this.reken(nu, true);
  }
  reken(nu, eerste = false) {
    this.gerekend = nu;
    if (!this.hier) { this.doel = this.gids = null; return this.stuur({ t: 'fout', tekst: 'Ik zie je truck nog niet. Stap in het spel in je cabine.' }); }
    const o = { gemist: this.gemist, rood: this.doel.rood }, r = this.doel.rondje ? langsRood(this.net, this.hier, this.gemist, undefined, d => this.hard?.has(d)) : naarDoel(this.net, this.hier, this.doel, o);
    if (!r) { if (!eerste && this.gids) return; this.doel = this.gids = null; return this.stuur({ t: 'fout', tekst: 'Ik kan vanaf hier geen route vinden. Rijd een stukje door en probeer het nog eens.' }); }
    this.gids = new Gids(r); this.stuur(this.routeBericht());
    if (r.eerstKeren) this.zeg(ZIN.keer); else if (eerste) this.zeg(this.doel.rondje ? ZIN.rondje : ZIN.klaar);
  }
  routeBericht() { const r = this.gids.r; return { t: 'route', lijn: r.lijn.map(p => [Math.round(p[0]), Math.round(p[1])]), s: r.s.map(r1), begin: r1(r.begin), eind: r1(r.eind), rondje: !!this.doel.rondje, doel: this.doel.rondje ? null : [this.doel.x, this.doel.z] }; }
  stop() { this.doel = this.gids = null; this.stuur({ t: 'route', lijn: null }); }
}
module.exports = { Dash };
