// Test van de content-crew met een nagebootste Claude. Gebruik: bash build.sh && NODE_PATH=$(npm root -g) node tools/test-crew.js
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const SHOT = process.env.SHOT || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FOUT ') + m); if (!c) fails++; };
const mock = mode => `
  window.__prompts = [];
  const sample = async () => ({ text: '' });
  sample.json = async prompt => {
    window.__prompts.push(prompt);
    await new Promise(r => setTimeout(r, 150));
    if (/Je bent de ideeënzoeker/.test(prompt)) { if ('${mode}' === 'ideeStuk') return { geen: 'lijst' }; return [
      { kanaal: 'linkedin', vorm: 'reel', thema: 'Belknop', haak: 'Je klant belt je concurrent.', invalshoek: 'Belknop bovenaan.' },
      { kanaal: 'linkedin', vorm: 'post', thema: 'Openingstijden', haak: 'Dicht op zondag?', invalshoek: 'Klopt het?' },
      { kanaal: 'google', vorm: 'post', thema: 'Aanbod', haak: 'Snel online.', invalshoek: 'Pakket.' }]; }
    if (/Je bent de schrijver/.test(prompt)) return [
      { nr: 3, tekst: 'Al 200 klanten gingen je voor.' }, { nr: 1, tekst: 'HAAK (0-3 sec)\\nJe klant belt je concurrent.<img src=x onerror="window.__xss=1">' }, { nr: 2, tekst: 'Dicht op zondag? Bel [telefoonnummer].' }];
    if (/Je bent de factchecker/.test(prompt)) {
      if ('${mode}' === 'checkStuk') throw { code: 'rate_limited' };
      const out = [
        { nr: 2, tekst: 'Dicht op zondag? Bel [telefoonnummer].', punten: [] },
        { nr: 3, tekst: 'Snel online.', punten: [{ claim: '200 klanten', oordeel: 'fout', uitleg: 'Geschrapt.', open: false }] }];
      if ('${mode}' !== 'checkMist') out.push({ nr: 1, tekst: 'HAAK (0-3 sec)\\nJe klant belt je concurrent.<img src=x onerror="window.__xss=1">', punten: [] });
      return out;
    }
    throw { code: 'upstream_error' };
  };
  window.claude = { use: async n => n === 'sample' && '${mode}' !== 'geenAI' ? sample : null };`;

(async () => {
  const b = await chromium.launch();
  const run = async (mode, fn) => {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(mock(mode));
    await p.goto(FILE); await p.waitForFunction(() => Store.ready);
    await p.evaluate(() => { installStarter(); location.hash = 'content'; });
    await p.waitForSelector('[data-act="genPosts"]');
    await p.click('[data-act="genPosts"]');
    await fn(p);
    ok(!errs.length, `[${mode}] geen JS-fouten ${errs.join(' | ')}`);
    await ctx.close();
  };
  const klaar = p => p.waitForFunction(() => !crew.bezig && posts().length >= 3 && !busy.posts);
  const lees = p => p.evaluate(() => Object.fromEntries(posts().map(x => [x.thema, x])));

  await Promise.all([
    run('goed', async p => {
      await p.waitForFunction(() => crew.stappen.schrijver && crew.stappen.schrijver.status === 'bezig');
      ok(await p.isDisabled('[data-act="genPosts"]'), 'knop uit zolang de crew werkt');
      ok((await p.evaluate(() => runPosts(3).catch(e => e.code))) === 'crew_bezig', 'tweede run tegelijk wordt geweigerd');
      await klaar(p);
      const st = await lees(p), pr = await p.evaluate(() => window.__prompts);
      ok(Object.keys(st).length === 3 && pr.length === 3, 'drie agents, drie posts');
      ok(st.Belknop.vorm === 'reel' && st.Belknop.kanaal === 'instagram' && st.Belknop.check.status === 'goed', 'reel-script staat op Instagram en is gecheckt');
      ok(st.Openingstijden.check.status === 'nakijken' && /telefoonnummer/.test(st.Openingstijden.check.punten[0].claim), 'lege plek wordt gemeld');
      ok(st.Aanbod.check.status === 'aangepast' && st.Aanbod.tekst === 'Snel online.', 'verzonnen aantal is geschrapt, volgorde klopt');
      ok(Object.values(st).every(x => x.status === 'idee' && x.bron === 'ai'), 'niets wordt vanzelf geplaatst');
      ok(!pr.some(x => /Vertigo/.test(x)), 'leadnamen gaan niet mee naar de crew');
      ok(!(await p.evaluate(() => window.__xss)), 'HTML in een tekst wordt niet uitgevoerd');
      ok(/Kijk dit na/.test(await p.textContent('.posts')), 'oordeel zichtbaar bij de post');
      if (SHOT) { await p.screenshot({ path: SHOT + '-breed.png' }); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); await p.screenshot({ path: SHOT + '-mobiel.png' }); }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen horizontaal scrollen');
      await p.evaluate(id => postModal(id), st.Aanbod.id);
      await p.fill('[data-form="post"] textarea', 'Zelf herschreven'); await p.click('[data-form="post"] [type=submit]');
      const na = await lees(p);
      ok(na.Aanbod.tekst === 'Zelf herschreven' && !na.Aanbod.check, 'zelf aanpassen haalt het oude oordeel weg');
      await p.evaluate(async () => { const t = newTask({ titel: 'Content', eigenaar: 'ai', type: 'post', afdeling: 'marketing' }); Store.put('tasks', t); window.__t = t.id; await executeTask(t.id); });
      ok(await p.evaluate(() => { const t = Store.get('tasks', window.__t); return t.status === 'klaar' && /Kijk er 1 na/.test(t.output); }), 'werkdag-taak gebruikt de crew');
      ok(/Belknop/.test((await p.evaluate(() => window.__prompts))[3]), 'ideeënzoeker ziet eerdere posts');
    }),
    run('checkStuk', async p => { await klaar(p); const st = Object.values(await lees(p));
      ok(st.length === 3 && st.every(x => x.bron === 'ai' && x.check.status === 'niet'), 'factchecker stuk: teksten bewaard als niet gecheckt'); }),
    run('checkMist', async p => { await klaar(p); const st = await lees(p);
      ok(st.Belknop.check.status === 'niet' && st.Aanbod.check.status === 'aangepast', 'overgeslagen tekst heet niet gecheckt'); }),
    run('ideeStuk', async p => { await klaar(p); const st = Object.values(await lees(p));
      ok(st.length === 3 && st.every(x => x.bron === 'sjabloon'), 'ideeënzoeker stuk: sjablonen'); }),
    run('geenAI', async p => { await klaar(p); const st = Object.values(await lees(p));
      ok(st.length === 3 && st.every(x => x.bron === 'sjabloon' && !x.check), 'zonder AI: sjablonen zonder oordeel'); })
  ]);
  await b.close();
  console.log(fails ? `\n${fails} FOUT(EN)` : '\nALLE TESTS GESLAAGD'); process.exit(fails ? 1 : 0);
})();
