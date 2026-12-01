// Test van de online akkoordroute (/akkoord/<token>) tegen wrangler dev met testoffertes in de lokale D1.
// Voorbereiden: zie de stappen in README of deploy.sh; tokens: tokOPEN_…, tokOLD_… (verlopen), tokGONE_… (ingetrokken).
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOTS = process.env.SHOTS || '';
const OPEN = '/akkoord/tokOPEN_abcdefghijklmnopqrstuvwx';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FOUT ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const [w, t] of [[1440, 'desktop'], [390, 'mobiel']]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const r = await p.goto(BASE + OPEN);
    ok(r.status() === 200, `${t}: offertepagina laadt`);
    ok((r.headers()['x-robots-tag'] || '').includes('noindex') && r.headers()['cache-control'] === 'no-store', `${t}: noindex en no-store`);
    const txt = await p.textContent('main');
    ok(/Offerte voor Bakkerij <Test> & Zn/.test(txt), `${t}: klantnaam veilig getoond (geen HTML)`);
    ok(/€\s?1\.115,00/.test(txt) && /€\s?1\.349,15/.test(txt), `${t}: totalen kloppen (1.115 excl, 1.349,15 incl)`);
    ok(/29,00 per maand/.test(txt), `${t}: onderhoud getoond`);
    ok(await p.isVisible('a[href="/voorwaarden/"]'), `${t}: link naar voorwaarden`);
    ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${t}: geen horizontale scroll`);
    ok(errs.length === 0, `${t}: geen fouten ${errs.join('|')}`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/akkoord-${t}.png`, fullPage: true });
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(BASE + OPEN);
  await Promise.all([p.waitForNavigation(), p.click('.offer-sign button[type=submit]')]);
  ok(/Vul je volledige naam in/.test(await p.textContent('main')), 'zonder naam: foutmelding');
  await p.fill('#a-naam', 'Jan Jansen');
  await Promise.all([p.waitForNavigation(), p.click('.offer-sign button[type=submit]')]);
  ok(/Zet het vinkje/.test(await p.textContent('main')), 'zonder vinkje: foutmelding');
  await p.fill('#a-naam', 'Jan Jansen'); await p.check('#a-ok');
  await Promise.all([p.waitForNavigation(), p.click('.offer-sign button[type=submit]')]);
  const done = await p.textContent('main');
  ok(/Akkoord gegeven/.test(done) && /Jan Jansen/.test(done), 'akkoord vastgelegd en getoond');
  ok(!(await p.isVisible('.offer-sign')), 'formulier verdwenen na akkoord');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/akkoord-gedaan.png`, fullPage: true });
  // nogmaals posten verandert niets
  let r = await fetch(BASE + '/api/akkoord', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ token: 'tokOPEN_abcdefghijklmnopqrstuvwx', naam: 'Iemand Anders', akkoord: 'ja' }) });
  ok(r.status === 303, 'tweede akkoord geeft doorverwijzing');
  ok(!/Iemand Anders/.test(await (await fetch(BASE + OPEN)).text()), 'tweede akkoord overschrijft het eerste niet');
  // verlopen en ingetrokken
  let html = await (await fetch(BASE + '/akkoord/tokOLD_abcdefghijklmnopqrstuvwxy')).text();
  ok(/verlopen/.test(html) && !/name="naam"/.test(html), 'verlopen offerte: geen formulier');
  r = await fetch(BASE + '/api/akkoord', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ token: 'tokOLD_abcdefghijklmnopqrstuvwxy', naam: 'Jan', akkoord: 'ja' }) });
  html = await (await fetch(BASE + '/akkoord/tokOLD_abcdefghijklmnopqrstuvwxy')).text();
  ok(!/Akkoord gegeven/.test(html), 'verlopen offerte kan niet geaccepteerd worden');
  r = await fetch(BASE + '/akkoord/tokGONE_abcdefghijklmnopqrstuvwx'); ok(r.status === 404, 'ingetrokken offerte geeft 404');
  r = await fetch(BASE + '/akkoord/bestaat-niet'); ok(r.status === 404, 'onbekende link geeft 404');
  r = await fetch(BASE + '/akkoord/tokNONE_abcdefghijklmnopqrstuvwx'); ok(r.status === 404, 'onbekend token geeft 404');
  r = await fetch(BASE + '/api/akkoord', { method: 'POST', redirect: 'manual', headers: { origin: 'https://evil.example' }, body: new URLSearchParams({ token: 'tokOLD_abcdefghijklmnopqrstuvwxy', naam: 'X', akkoord: 'ja' }) });
  ok(r.status === 403, 'akkoord vanaf andere site geweigerd');
  r = await fetch(BASE + '/_tpl/akkoord.html'); ok(r.status === 404, 'sjabloon niet los op te vragen');
  r = await fetch(BASE + '/voorwaarden/'); ok(r.status === 200 && /Aansprakelijkheid/.test(await r.text()), 'voorwaardenpagina live');
  await b.close();
  console.log(fails ? `\n${fails} FOUT(EN)` : '\nALLE TESTS GESLAAGD'); process.exit(fails ? 1 : 0);
})();
