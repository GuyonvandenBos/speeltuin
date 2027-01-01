'use strict';
// Het brein achter het telefoonscherm: volgt je truck, houdt de route bij en bepaalt wat er gezegd wordt.
const { Net, naarDoel, langsRood, inDeBuurt } = require('./route'), { Gids, ZIN } = require('./gids');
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
    const dt = Math.min(1, (nu - this.laatst) / 1000), sprong = this.hier && Math.hypot(t.x - this.hier.x, t.z - this.hier.z) > 1500; this.laatst = nu; this.hier = t;
    this.stuur({ t: 'pos', x: r1(t.x), z: r1(t.z), k: Math.round(t.koers * 1e3) / 1e3, v: Math.round(Math.abs(t.snelheid) * 3.6), max: Math.round(t.max * 3.6), b: Math.round(t.brandstof), tank: Math.round(t.tank), pauze: t.pauze });
    this.opdrachtVan(t.lading, nu);
    if (t.pauze) return;
    this.gehad(t, nu);
    // Na een tussenstop gaan we verder met wat je deed, zodra je weer op de weg rijdt.
    if (this.halte && Math.hypot(t.x - this.halte.x, t.z - this.halte.z) > 200 && !this.terrein(t)) { const v = this.verder; this.halte = this.verder = null; if (v) { this.doel = v; if (this.reken(nu) !== false) this.zeg(ZIN.verder); return; } }
    if (!this.gids) return;
    if (sprong) return this.reken(nu); // van de boot, of met een sleepwagen verplaatst
    // Op een terrein is er geen weg om te volgen: niets zeggen en niets herberekenen tot je weer op de weg rijdt.
    if (this.terrein(t)) {
      if (this.doel.tussen && Math.hypot(t.x - this.doel.x, t.z - this.doel.z) < 140) return this.aangekomen();
      if (this.doel.lading && Math.hypot(t.x - this.doel.x, t.z - this.doel.z) < 140) { this.zeg(ZIN.eind); return this.stop(); }
      return this.stuur({ t: 'gids', s: r1(this.gids.langs), over: null, actie: null, rest: Math.max(0, Math.round(this.gids.r.eind - this.gids.langs)), terrein: true });
    }
    const g = this.gids.stap(t, dt);
    this.stuur({ t: 'gids', s: r1(g.langs), over: g.over === null ? null : Math.round(g.over), actie: g.actie && { soort: g.actie.soort, afslag: g.actie.afslag, naar: g.actie.naar, hoek: g.actie.hoek, links: g.actie.links }, stroken: g.stroken || undefined, rest: Math.max(0, Math.round(g.rest)) });
    if (g.klaar && this.doel.tussen) return this.aangekomen();
    if (g.zeg && !(g.klaar && this.doel.rondje)) this.zeg(g.zeg, g.spoed);
    if (g.klaar && !this.doel.rondje) return this.stop();
    if (nu - (this.gerekend || 0) < 5000) return;
    if (g.weg) { if (!this.net.opWeg(t.x, t.z, t.koers)) return; if (nu - (this.gemeld || 0) > 45000) this.zeg(ZIN.anders); this.gemeld = nu; this.reken(nu); } else if (this.doel.rondje && g.rest < 1200) this.reken(nu);
  }
  terrein(t) { return this.net.opTerrein(t.x, t.z, t.koers); }
  // Je lading uit het spel. Rijd je nog nergens heen, dan begint de route vanzelf.
  opdrachtVan(l, nu) {
    const k = l ? [l.naar.stadId, l.naar.bedrijfId, l.van.bedrijfId, l.wat, l.geladen].join('|') : ''; if (k === (this.ladingWas || '')) return; this.ladingWas = k;
    const was = this.lading; this.lading = null;
    if (l) { const p = l.geladen || !l.van.bedrijfId ? l.naar : l.van, B = this.net.bedrijven, plek = B.find(b => b[0] === p.stadId && b[1] === p.bedrijfId) || B.find(b => b[0] === p.stadId); if (plek) this.lading = { x: plek[3], z: plek[4], terrein: plek[2], ophalen: p === l.van, stad: p.stad || p.stadId, bedrijf: p.bedrijf || p.bedrijfId, wat: l.wat }; }
    this.stuur(this.ladingBericht());
    if (!this.lading) { if (this.verder?.lading) this.verder = null; if (was && this.doel?.lading) this.stop(); return; }
    if (this.doel?.tussen || this.halte) { this.verder = this.ladingDoel(false); return this.zeg(this.ladingZin()); } // eerst de tussenstop afmaken
    if (!this.doel || this.doel.lading) this.naarLading(!!this.doel?.rood, nu); else this.zeg(this.ladingZin());
  }
  ladingBericht() { const l = this.lading; return { t: 'lading', l: l && { stad: l.stad, bedrijf: l.bedrijf, ophalen: l.ophalen, x: l.x, z: l.z } }; }
  ladingZin() { const l = this.lading; return (l.ophalen ? ZIN.ophalen : ZIN.lading)(l.bedrijf, l.stad); }
  ladingDoel(rood) { const l = this.lading; return { x: l.x, z: l.z, terrein: l.terrein, rood, lading: true }; }
  naarLading(rood, nu) { this.verder = this.halte = null; this.doel = this.ladingDoel(rood); if (this.reken(nu) !== false) this.zeg(this.ladingZin()); }
  // Wat je rijdt telt meteen mee, ook al slaat het spel maar af en toe op.
  gehad(t, nu) {
    if (!this.mist || Math.abs(t.snelheid) < 1) return;
    const i = [], op = this.hard.size ? this.net.bij(t.x, t.z, t.koers, 25)[0] : null, hier = op ? this.net.deel[op.e] : -1;
    for (const d of this.net.rond(t.x, t.z)) if (this.mist[d] && (d === hier || !this.hard.has(d))) { this.mist[d] = false; this.gedacht.set(d, nu); const k = this.index(this.net.nrs[d]); if (k !== undefined) i.push(k); }
    if (i.length) this.stuur({ t: 'gehad', i });
  }
  // Met spoed mag een zin een andere onderbreken; de rest komt netjes na elkaar.
  zeg(tekst, spoed = false) { this.stuur({ t: 'zeg', tekst, spoed }); }
  buurt() { return { t: 'buurt', l: this.hier ? inDeBuurt(this.net, this.terrein(this.hier) ? { ...this.hier, koers: null } : this.hier) : [] }; }
  tussenstop(i, nu) {
    const p = this.net.plaatsen[i]; if (!p) return;
    if (this.doel && !this.doel.tussen) this.verder = this.doel;
    this.halte = null; this.doel = { x: p[3], z: p[4], terrein: p[2], tussen: p[0] ? 'tank' : 'rust' }; const v = this.verder;
    if (this.reken(nu, true) === false && v) { this.doel = v; this.verder = null; this.reken(nu); }
  }
  aangekomen() { const d = this.doel; this.zeg(ZIN[d.tussen], true); this.halte = { x: d.x, z: d.z }; this.doel = this.gids = null; this.stuur({ t: 'route', lijn: null, verder: !!this.verder }); }
  opdracht(m, nu = Date.now()) {
    if (m.t === 'buurt') return this.stuur(this.buurt());
    if (m.t === 'plaats') return this.tussenstop(m.i, nu);
    if (['naar', 'rondje', 'stop'].includes(m.t)) this.verder = this.halte = null;
    if (m.t === 'naar' && Number.isFinite(m.x) && Number.isFinite(m.z)) this.doel = { x: m.x, z: m.z, rood: !!m.rood };
    else if (m.t === 'rondje') this.doel = { rondje: true };
    else if (m.t === 'lading' && this.lading) return this.naarLading(!!m.rood, nu);
    else if (m.t === 'stop') return this.stop();
    else return;
    this.reken(nu, true);
  }
  reken(nu, eerste = false) {
    this.gerekend = nu;
    if (!this.hier) { this.doel = this.gids = null; return this.stuur({ t: 'fout', tekst: 'Ik zie je truck nog niet. Stap in het spel in je cabine.' }); }
    const o = { gemist: this.gemist, rood: this.doel.rood }, los = this.terrein(this.hier), r = this.doel.rondje ? langsRood(this.net, this.hier, this.gemist, undefined, d => this.hard?.has(d)) : naarDoel(this.net, los ? { ...this.hier, koers: null } : this.hier, this.doel, o);
    if (!r) { if (!eerste && this.gids) return false; this.doel = this.gids = null; this.stuur({ t: 'fout', tekst: 'Ik kan vanaf hier geen route vinden. Rijd een stukje door en probeer het nog eens.' }); return false; }
    this.gids = new Gids(r); this.stuur(this.routeBericht());
    if (r.eerstKeren && !los) this.zeg(ZIN.keer); else if (eerste) this.zeg(this.doel.rondje ? ZIN.rondje : ZIN.klaar);
  }
  routeBericht() { const r = this.gids.r; return { t: 'route', lijn: r.lijn.map(p => [Math.round(p[0]), Math.round(p[1])]), s: r.s.map(r1), begin: r1(r.begin), eind: r1(r.eind), rondje: !!this.doel.rondje, lading: !!this.doel.lading, tussen: this.doel.tussen || null, doel: this.doel.rondje ? null : [this.doel.x, this.doel.z] }; }
  stop() { this.verder = this.halte = null; this.doel = this.gids = null; this.stuur({ t: 'route', lijn: null }); }
}
module.exports = { Dash };
