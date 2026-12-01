// End-to-end test van de Wavemarrow-site.
// Gebruik: BASE=http://127.0.0.1:8787 SHOTS=/pad node tools/test-site.js        (Nederlands)
//          BASE=http://en.localhost:8787 node tools/test-site.js                 (Engels, lokaal)
//          LIVE=1 BASE=https://wavemarrow.com node tools/test-site.js            (Engels, live)
const { chromium } = require('playwright');
const http = require('http');
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOTS = process.env.SHOTS || '';
const EN = /en\.localhost|wavemarrow\.com/.test(BASE);
const PAGES = EN
  ? ['/', '/work/', '/pricing/', '/contact/', '/contact/thanks/', '/terms/', '/privacy/', '/bestaat-niet']
  : ['/', '/werk/', '/prijzen/', '/website-laten-maken-vlissingen/', '/website-voor-kappers-en-salons/', '/website-voor-klus-en-schildersbedrijven/', '/contact/', '/contact/bedankt/', '/voorwaarden/', '/privacy/', '/bestaat-niet'];
const PRICING = EN ? '/pricing/' : '/prijzen/';
// fetch() die ook met en.localhost werkt (Node kent *.localhost niet): via 127.0.0.1 met de juiste Host-header.
const nodeFetch = global.fetch;
global.fetch = (u, opts = {}) => {
  const url = new URL(u);
  if (url.hostname !== 'en.localhost') return nodeFetch(u, opts);
  return new Promise((resolve, reject) => {
    const headers = { ...(opts.headers || {}), host: url.host };
    let body = opts.body;
    if (body instanceof URLSearchParams) { headers['content-type'] = 'application/x-www-form-urlencoded'; body = body.toString(); }
    const req = http.request({ host: '127.0.0.1', port: url.port, path: url.pathname + url.search, method: opts.method || 'GET', headers }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: { get: k => res.headers[k.toLowerCase()] || null }, text: async () => text, json: async () => JSON.parse(text) });
      });
    });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
};
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FOUT ') + msg); if (!cond) failures++; };

(async () => {
  const b = await chromium.launch();
  const links = new Set();
  for (const [vw, vh, tag] of [[1440, 900, 'desktop'], [390, 844, 'mobiel']]) {
    for (const path of PAGES) {
      const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push('pageerror: ' + e.message));
      p.on('console', m => { if (m.type() === 'error' && !(path === '/bestaat-niet' && /404/.test(m.text())) && !/challenges\.cloudflare\.com|turnstile|Private Access Token|401|^%c|data:,/i.test(m.text())) errs.push('console: ' + m.text()); });
      p.on('requestfailed', r => { if (!/challenges\.cloudflare\.com/.test(r.url())) errs.push('requestfailed: ' + r.url()); });
      const res = await p.goto(BASE + path, { waitUntil: path.startsWith('/contact/') && path === '/contact/' ? 'load' : 'networkidle' });
      if (path === '/contact/') await p.waitForTimeout(2500);
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } window.scrollTo({ top: 0, behavior: 'instant' }); });
      await p.waitForTimeout(600);
      const info = await p.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        badImgs: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src),
        hidden: [...document.querySelectorAll('.reveal')].filter(e => getComputedStyle(e).opacity === '0').length,
        h1: document.querySelectorAll('h1').length,
        title: document.title,
        links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
        fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family),
      }));
      info.links.forEach(l => links.add(l));
      const expected = path === '/bestaat-niet' ? 404 : 200;
      const lang = await p.getAttribute('html', 'lang');
      ok(lang === (EN ? 'en' : 'nl'), `${tag} ${path} taal ${lang}`);
      ok(res.status() === expected, `${tag} ${path} status ${res.status()}`);
      ok(!info.overflow, `${tag} ${path} geen horizontale scroll`);
      ok(info.badImgs.length === 0, `${tag} ${path} alle afbeeldingen laden ${info.badImgs.join(' ')}`);
      ok(info.hidden === 0, `${tag} ${path} alle inhoud zichtbaar na scrollen (${info.hidden} verborgen)`);
      ok(info.h1 === 1, `${tag} ${path} precies één h1`);
      ok(info.fonts.includes('Space Grotesk') && info.fonts.includes('Inter'), `${tag} ${path} eigen lettertypes geladen`);
      ok(errs.length === 0, `${tag} ${path} geen fouten ${errs.join(' | ')}`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${tag}-${path.replace(/\//g, '_') || 'home'}.png`, fullPage: true });
      await ctx.close();
    }
  }

  // Interne links
  const internal = [...links].filter(l => l.startsWith('/') && !l.startsWith('//'));
  for (const l of internal) {
    const r = await fetch(BASE + l.split('#')[0], { redirect: 'manual' });
    ok(r.status === 200, `link ${l} -> ${r.status}`);
  }

  // Mobiel menu
  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.goto(BASE + '/');
    ok(!(await p.isVisible('#site-nav')), 'menu dicht bij start (mobiel)');
    await p.click('.menu-btn');
    ok(await p.isVisible(`#site-nav a[href="${PRICING}"]`), 'menu opent');
    ok((await p.getAttribute('.menu-btn', 'aria-expanded')) === 'true', 'aria-expanded klopt');
    await p.keyboard.press('Escape');
    ok(!(await p.isVisible('#site-nav')), 'Escape sluit menu');
    await p.close();
  }

  // Calculator
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(BASE + PRICING);
    const norm = t => t.replace(/\s/g, ' ');
    ok(norm(await p.textContent('#sumExcl')) === (EN ? '€995' : '€ 995'), 'calculator start op Groei € 995');
    await p.check('input[name="basis"][value="maatwerk"]');
    await p.click('[data-step="1"]'); await p.click('[data-step="1"]');
    await p.check('#optTeksten');
    const excl = norm(await p.textContent('#sumExcl'));
    const incl = norm(await p.textContent('#sumIncl'));
    ok(excl === (EN ? '€2,480' : '€ 2.480'), `calculator: eigen ontwerp + 2 pagina's + teksten = € 2.480 (kreeg ${excl})`);
    ok(incl === (EN ? '€3,000.80' : '€ 3.000,80'), `calculator incl. btw € 3.000,80 (kreeg ${incl})`);
    ok(await p.isDisabled('#optGbp') && await p.isChecked('#optGbp'), 'Google Bedrijfsprofiel inbegrepen bij eigen ontwerp');
    await p.check('input[name="basis"][value="start"]');
    ok(!(await p.isDisabled('#optGbp')), 'Google Bedrijfsprofiel kiesbaar bij Start');
    const href = await p.getAttribute('#calcCta', 'href');
    ok(href.startsWith('/contact/?pakket=start'), 'offerteknop neemt keuze mee');
    await p.click('#calcCta');
    await p.waitForURL(/\/contact\//);
    ok((await p.inputValue('#f-bericht')).startsWith(EN ? 'I am interested in: Start' : 'Ik heb interesse in: Start'), 'contactformulier vooraf ingevuld vanuit calculator');
    await p.close();
  }

  if (process.env.LIVE) {
    // Live: geen nepaanvragen versturen. Wel controleren dat Turnstile echte controle doet.
    const base = { naam: 'Live Test', email: 'live@example.com', bericht: 'Controle zonder opslag.', akkoord: 'ja', soort: 'website', budget: 'onbekend' };
    let r = await fetch(BASE + '/api/aanvraag', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(base) });
    let j = await r.json();
    ok(r.status === 400 && /robot/.test(j.error), `live: zonder Turnstile-bewijs geweigerd (${r.status})`);
    r = await fetch(BASE + '/api/aanvraag', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ ...base, 'cf-turnstile-response': 'nep-token' }) });
    j = await r.json();
    ok(r.status === 400 && /spam/.test(j.error), `live: nep-bewijs door echte Turnstile-controle geweigerd (${r.status}: ${j.error})`);
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(BASE + '/contact/', { waitUntil: 'load' });
    await p.waitForTimeout(4000);
    const frames = p.frames().filter(f => /challenges\.cloudflare\.com/.test(f.url())).length;
    ok(frames > 0, `live: Turnstile-widget laadt op de contactpagina (${frames} frame)`);
    await p.close();
    r = await fetch(BASE + '/api/health'); ok(r.status === 200, 'live: health ok');
    r = await fetch(BASE + '/'); ok(r.headers.get('strict-transport-security') && r.headers.get('content-security-policy'), 'live: HSTS en CSP aanwezig');
    const noindex = (r.headers.get('x-robots-tag') || '').includes('noindex');
    if (/workers\.dev/.test(BASE)) ok(noindex, 'live: workers.dev-adres wordt niet geïndexeerd');
    else {
      ok(!noindex, 'live: echte domein mag geïndexeerd worden');
      const html = await (await fetch(BASE + '/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/130', accept: 'text/html' } })).text();
      ok(!/cloudflareinsights/.test(html), 'live: geen bezoekersstatistieken-script ingevoegd');
      for (const [from, to] of [['http://wavemarrow.nl/', 'https://wavemarrow.nl/'], ['https://www.wavemarrow.nl/werk/', 'https://wavemarrow.nl/werk/'], ['http://wavemarrow.com/', 'https://wavemarrow.com/'], ['https://www.wavemarrow.com/prijzen/', 'https://wavemarrow.com/prijzen/'], ['https://wavemarrow.com/prijzen/', 'https://wavemarrow.com/pricing/'], ['https://wavemarrow.nl/en/work/', 'https://wavemarrow.com/work/'], ['https://wavemarrow.com/akkoord/abc', 'https://wavemarrow.nl/akkoord/abc']]) {
        const rr = await fetch(from, { redirect: 'manual' });
        ok([301, 308].includes(rr.status) && rr.headers.get('location') === to, `live: ${from} -> ${rr.headers.get('location')} (${rr.status})`);
      }
    }
    await b.close();
    console.log(failures ? `\n${failures} FOUT(EN)` : '\nALLE TESTS GESLAAGD');
    process.exit(failures ? 1 : 0);
  }

  // Contactformulier: validatie en echte verzending (zonder soepel scrollen, zodat klikken niet op een bewegende pagina vallen)
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await p.goto(BASE + '/contact/', { waitUntil: 'load' });
    await p.click('#sendBtn');
    ok((await p.$$('.field.invalid')).length >= 4, 'lege velden geven foutmeldingen');
    await p.fill('#f-naam', 'Test Persoon');
    await p.fill('#f-email', 'test@example.com');
    await p.fill('#f-tel', '06 12345678');
    await p.check('input[name="soort"][value="web-app"]');
    await p.selectOption('#f-budget', '1000-2500');
    await p.fill('#f-bericht', 'Dit is een testaanvraag vanuit de geautomatiseerde test.');
    await p.check('#f-akkoord');
    await p.waitForFunction(() => { const t = document.querySelector('[name="cf-turnstile-response"]'); return t && t.value; }, null, { timeout: 20000 });
    await p.click('#sendBtn');
    await p.waitForSelector('#formDone:not([hidden])', { timeout: 15000 });
    ok((await p.textContent('#doneName')) === 'Test', 'succesmelding met voornaam');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/contact-success.png` });
    await p.close();
  }

  // Zonder JavaScript / API-randgevallen
  {
    let r = await fetch(BASE + '/api/aanvraag', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ naam: 'X', email: 'nee', bericht: 'kort' }) });
    ok(r.status === 400 && (r.headers.get('content-type') || '').includes('text/html'), `zonder JS: fout geeft HTML-pagina (${r.status})`);
    r = await fetch(BASE + '/api/aanvraag', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ website: 'spam', naam: 'Bot' }) });
    ok(r.status === 303, `honeypot: doet alsof het gelukt is (${r.status})`);
    r = await fetch(BASE + '/api/aanvraag', { method: 'GET' });
    ok(r.status === 405, `GET op API geeft 405 (${r.status})`);
    const good = { naam: 'Rate Test', email: 'rate@example.com', bericht: 'Test van de limiet per uur.', akkoord: 'ja', soort: 'website', budget: 'onbekend', 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX' };
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      const rr = await fetch(BASE + '/api/aanvraag', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(good) });
      statuses.push(rr.status);
    }
    ok(statuses.slice(0, 4).every(s => s === 200) && statuses[5] === 429, `limiet per uur werkt (${statuses.join(',')})`);
    r = await fetch(BASE + '/api/aanvraag', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', origin: 'https://evil.example' }, body: JSON.stringify(good) });
    ok(r.status === 403, `verzending vanaf andere site geweigerd (${r.status})`);
  }

  await b.close();
  console.log(failures ? `\n${failures} FOUT(EN)` : '\nALLE TESTS GESLAAGD');
  process.exit(failures ? 1 : 0);
})();
