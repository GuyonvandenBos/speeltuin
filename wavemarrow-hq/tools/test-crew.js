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
    if (/Je bent de vormgever/.test(prompt)) {
      if ('${mode}' === 'vormStuk') throw { code: 'rate_limited' };
      return [
        { nr: 1, slides: [{ kop: 'Je klant belt je concurrent.', accent: 'concurrent', icoon: 'telefoon' }, { kop: 'Al 200 klanten', icoon: 'vink' }, { kop: 'HAAK', accent: 'staat er niet in', icoon: 'constructor' }] },
        { nr: 2, slides: [{ kop: 'Dicht op zondag?', accent: 'zondag', sub: '<img src=x onerror="window.__xss=1">' }, { kop: 'Te veel' }] }];
    }
    throw { code: 'upstream_error' };
  };
  const downloads = { save: async ({ filename, data }) => { window.__bestand = { naam: filename, maat: data.size, kop: [...new Uint8Array(await data.slice(0, 32).arrayBuffer())] }; return { status: 'saved' }; } };
  window.claude = { use: async n => n === 'sample' && '${mode}' !== 'geenAI' ? sample : n === 'downloads' ? downloads : null };`;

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
      ok(Object.keys(st).length === 3 && pr.length === 4, 'vier agents, drie posts');
      ok(st.Belknop.vorm === 'reel' && st.Belknop.kanaal === 'instagram' && st.Belknop.check.status === 'goed', 'reel-script staat op Instagram en is gecheckt');
      ok(st.Openingstijden.check.status === 'nakijken' && /telefoonnummer/.test(st.Openingstijden.check.punten[0].claim), 'lege plek wordt gemeld');
      ok(st.Aanbod.check.status === 'aangepast' && st.Aanbod.tekst === 'Snel online.', 'verzonnen aantal is geschrapt, volgorde klopt');
      ok(Object.values(st).every(x => x.status === 'idee' && x.bron === 'ai'), 'niets wordt vanzelf geplaatst');
      ok(!pr.some(x => /Vertigo/.test(x)), 'leadnamen gaan niet mee naar de crew');
      ok(!(await p.evaluate(() => window.__xss)), 'HTML in een tekst wordt niet uitgevoerd');
      ok(/Kijk dit na/.test(await p.textContent('.posts')), 'oordeel zichtbaar bij de post');
      const b1 = st.Belknop.beeld.slides;
      ok(b1.length === 2 && b1[0].icoon === 'telefoon' && !b1.some(s => /200/.test(s.kop)), 'cijfer dat niet in de tekst staat komt niet in beeld');
      ok(b1[1].accent === '' && b1[1].icoon === '', 'onbekend accent of icoon wordt genegeerd');
      ok(st.Openingstijden.beeld.slides.length === 1 && st.Aanbod.beeld.slides[0].kop === 'Snel online.', 'los beeld is één slide; overgeslagen tekst krijgt eigen zinnen');
      await p.waitForFunction(() => $$('canvas[data-mini]').length === 3 && $$('canvas[data-mini]').every(c => c.height > 200));
      ok(true, 'voorbeeld staat op elke kaart');
      await p.click(`[data-act="toonBeeld"][data-id="${st.Belknop.id}"]`); await p.waitForSelector('#reelCanvas');
      await p.fill('.beeld-reel input[data-k="kop"]', 'Zelf aangepaste scène'); await p.click('[data-act="maakVideo"]');
      const sel = '[data-act="videoOpslaan"]'; await p.waitForSelector(sel, { timeout: 20000 });
      const bestand = async s => { await p.evaluate(() => { window.__bestand = null; }); await p.click(s); return (await p.waitForFunction(() => window.__bestand)).jsonValue(); };
      const film = await bestand(sel);
      ok(/\.mp4$/.test(film.naam) && film.maat > 20000 && String.fromCharCode(...film.kop.slice(4, 8)) === 'ftyp', 'reelvideo is een echt mp4-bestand');
      ok((await lees(p)).Belknop.beeld.slides[0].kop === 'Zelf aangepaste scène', 'woorden in beeld zijn aan te passen');
      await p.evaluate(() => closeModal());
      await p.click(`[data-act="toonBeeld"][data-id="${st.Openingstijden.id}"]`);
      const plaat = Buffer.from((await bestand('[data-act="beeldPng"]')).kop);
      ok(plaat.readUInt32BE(16) === 1080 && plaat.readUInt32BE(20) === 1350, 'beeld is een png van 1080 x 1350');
      await p.evaluate(() => closeModal());
      if (SHOT) { await p.screenshot({ path: SHOT + '-breed.png' }); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); await p.screenshot({ path: SHOT + '-mobiel.png' }); }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen horizontaal scrollen');
      await p.evaluate(id => postModal(id), st.Aanbod.id);
      await p.fill('[data-form="post"] textarea', 'Zelf herschreven'); await p.click('[data-form="post"] [type=submit]');
      const na = await lees(p);
      ok(na.Aanbod.tekst === 'Zelf herschreven' && !na.Aanbod.check && !na.Aanbod.beeld, 'zelf aanpassen haalt het oude oordeel en beeld weg');
      await p.evaluate(async () => { const t = newTask({ titel: 'Content', eigenaar: 'ai', type: 'post', afdeling: 'marketing' }); Store.put('tasks', t); window.__t = t.id; await executeTask(t.id); });
      ok(await p.evaluate(() => { const t = Store.get('tasks', window.__t); return t.status === 'klaar' && /Kijk er 1 na/.test(t.output); }), 'werkdag-taak gebruikt de crew');
      ok(/Belknop/.test((await p.evaluate(() => window.__prompts))[4]), 'ideeënzoeker ziet eerdere posts');
    }),
    run('checkStuk', async p => { await klaar(p); const st = Object.values(await lees(p));
      ok(st.length === 3 && st.every(x => x.bron === 'ai' && x.check.status === 'niet'), 'factchecker stuk: teksten bewaard als niet gecheckt'); }),
    run('vormStuk', async p => { await klaar(p); const st = Object.values(await lees(p));
      ok(st.length === 3 && st.every(x => x.bron === 'ai' && x.beeld.slides.length && x.check), 'vormgever stuk: teksten en oordeel bewaard, beeld uit de eigen zinnen'); }),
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
