'use strict';
// Het brein achter het telefoonscherm: volgt je truck, houdt de route bij en bepaalt wat er gezegd wordt.
const { Net, naarDoel, langsRood } = require('./route'), { Gids } = require('./gids');
const r1 = v => Math.round(v * 10) / 10;

class Dash {
  // stuur(bericht) gaat naar de telefoon; index(nr) geeft het volgnummer van een stuk weg op de kaart.
  constructor({ net, stuur, index }) { this.haalNet = net; this.stuur = stuur; this.index = index; this.had = new Set(); this.nieuw = []; this.doel = null; this.gids = null; this.hier = null; this.laatst = 0; }
  get net() { return this.N ??= new Net(this.haalNet()); }
  ontdekt(set) { this.had = new Set(set); this.nrs ??= this.net.nrs.map(BigInt); this.mist = this.nrs.map(n => !this.had.has(n)); }
  gemist = d => d >= 0 && !!this.mist?.[d];

  truck(t, nu = Date.now()) {
    if (!t) { if (this.hier) { this.hier = null; this.stuur({ t: 'geen' }); } return; }
    const dt = Math.min(1, (nu - this.laatst) / 1000); this.laatst = nu; this.hier = t;
    this.stuur({ t: 'pos', x: r1(t.x), z: r1(t.z), k: Math.round(t.koers * 1e3) / 1e3, v: Math.round(Math.abs(t.snelheid) * 3.6), max: Math.round(t.max * 3.6), b: Math.round(t.brandstof), tank: Math.round(t.tank), pauze: t.pauze });
    if (t.pauze) return;
    this.gehad(t); if (!this.gids) return;
    const g = this.gids.stap(t, dt);
    this.stuur({ t: 'gids', s: r1(g.langs), over: g.over === null ? null : Math.round(g.over), actie: g.actie && { soort: g.actie.soort, afslag: g.actie.afslag }, rest: Math.max(0, Math.round(g.rest)) });
    if (g.zeg && !(g.klaar && this.doel.rondje)) this.zeg(g.zeg);
    if (g.klaar && !this.doel.rondje) return this.stop();
    if (nu - (this.gerekend || 0) < 5000) return;
    if (g.weg) { this.zeg('Ik pas de route aan.'); this.reken(nu); } else if (this.doel.rondje && g.rest < 1200) this.reken(nu);
  }
  // Wat je rijdt telt meteen mee, ook al slaat het spel maar af en toe op.
  gehad(t) {
    if (!this.mist || Math.abs(t.snelheid) < 1) return;
    const q = this.net.bij(t.x, t.z, t.koers, 25)[0]; if (!q) return;
    const d = this.net.deel[q.e]; if (!this.mist[d]) return;
    this.mist[d] = false; const i = this.index(this.net.nrs[d]); if (i !== undefined) this.stuur({ t: 'gehad', i });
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
    const o = { gemist: this.gemist, rood: this.doel.rood }, r = this.doel.rondje ? langsRood(this.net, this.hier, this.gemist) : naarDoel(this.net, this.hier, this.doel, o);
    if (!r) { if (!eerste && this.gids) return; this.doel = this.gids = null; return this.stuur({ t: 'fout', tekst: 'Ik kan vanaf hier geen route vinden. Rijd een stukje door en probeer het nog eens.' }); }
    this.gids = new Gids(r); this.stuur(this.routeBericht());
    if (r.eerstKeren) this.zeg('Keer om zodra dat kan.'); else if (eerste) this.zeg(this.doel.rondje ? 'We gaan rode wegen zoeken.' : 'De route is klaar.');
  }
  routeBericht() { const r = this.gids.r; return { t: 'route', lijn: r.lijn.map(p => [Math.round(p[0]), Math.round(p[1])]), s: r.s.map(r1), begin: r1(r.begin), eind: r1(r.eind), rondje: !!this.doel.rondje, doel: this.doel.rondje ? null : [this.doel.x, this.doel.z] }; }
  stop() { this.doel = this.gids = null; this.stuur({ t: 'route', lijn: null }); }
}
module.exports = { Dash };
