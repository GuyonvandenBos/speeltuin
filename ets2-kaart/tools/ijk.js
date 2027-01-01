'use strict';
// Controle: vergelijkt onze telling met het officiële percentage in elke save.
const { kaart } = require('../lib/wegen'), { ontdekt, info } = require('../lib/save'), zoek = require('../lib/zoek');
(async () => {
  const t = Date.now(), k = await kaart(zoek.spelmap(), zoek.cachemap(), (a, b) => process.stderr.write(`\r${a}/${b} `));
  console.log('kaart', k.delen.length, 'delen', k.steden.length, 'steden', (Date.now() - t) / 1000 | 0, 's');
  const D = k.delen.map(d => ({ nr: BigInt(d[0]), weg: d[1] === 3, l: Math.hypot(d[2] - d[4], d[3] - d[5]) }));
  const pc = (a, b) => (100 * a / b).toFixed(2).padStart(6);
  for (const p of zoek.profielen()) {
    console.log('\n' + p.naam, '| officieel | aantal | wegen | kruispunten | weglengte | save-lijst / kaart');
    for (const s of p.saves.filter((_, i) => i % Math.ceil(p.saves.length / 6) === 0)) {
      const o = ontdekt(s.bestand), i = info(s.info), S = f => D.reduce((a, d) => a + f(d), 0), h = d => o.has(d.nr) ? 1 : 0;
      console.log(new Date(s.tijd).toISOString().slice(0, 16), i.deel === null ? '-' : (100 * i.deel).toFixed(2), pc(S(h), D.length), pc(S(d => d.weg * h(d)), S(d => +d.weg)), pc(S(d => !d.weg * h(d)), S(d => +!d.weg)), pc(S(d => d.l * h(d)), S(d => d.l)), pc(o.size, D.length), 'mods', i.mods.length);
    }
  }
})();
