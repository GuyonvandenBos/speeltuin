// Test van begin tot eind: offerte in HQ -> akkoordlink -> klant geeft akkoord op de site (wrangler dev) -> HQ ziet het.
// Vereist: wrangler dev op 127.0.0.1:8787 in ../wavemarrow-site met lokale D1 (schema.sql toegepast).
// Gebruik: bash build.sh && NODE_PATH=$(npm root -g) node tools/test-offerte.js
const { chromium } = require('playwright');
const path = require('path');
const { execFileSync } = require('child_process');
const SITE = path.resolve(__dirname, '../../wavemarrow-site');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const DEV = 'http://127.0.0.1:8787';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FOUT ') + m); if (!c) fails++; };
const d1 = sql => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'wavemarrow', '--local', '--json', '--command', sql], { cwd: SITE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
const q = v => "'" + String(v).replace(/'/g, "''") + "'";

const MOCK = `
  window.__off = []; window.__calls = [];
  const mcp = { async callTool(server, tool, input) {
    const m = input.code.match(/body: (\\{.*\\}) \\}\\); return/); const { sql, params } = JSON.parse(m[1]); window.__calls.push(sql);
    let rows = [];
    if (/^INSERT INTO offertes/.test(sql)) { const [token, nummer, created_at, klant, data, geldig_tot] = params; window.__off.push({ token, nummer, created_at, klant, data, geldig_tot, status: 'open' }); }
    else if (/FROM offertes WHERE token IN/.test(sql)) rows = window.__off.filter(o => params.includes(o.token));
    else if (/FROM offertes WHERE token = \\?/.test(sql)) rows = window.__off.filter(o => o.token === params[0]);
    else if (/^UPDATE offertes SET status = 'ingetrokken'/.test(sql)) window.__off.forEach(o => { if (o.token === params[0] && o.status === 'open') o.status = 'ingetrokken'; });
    else if (/FROM aanvragen/.test(sql)) rows = [];
    return { content: [], payload: { rows: rows.map(o => ({ ...o })) } };
  } };
  window.claude = { use: async n => n === 'mcp' ? mcp : n === 'permissions' ? { state: async () => 'prompt' } : null };`;

(async () => {
  d1("DELETE FROM offertes");
  const b = await chromium.launch();
  const ctx = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(MOCK);
  await p.goto(FILE); await p.waitForTimeout(800);
  // Profiel + lead + offerte via de echte UI
  await p.evaluate(() => {
    Store.put('meta', { ...clone(DEFAULT_PROFILE), achternaam: 'van den Bos', email: 'guyon@wavemarrow.nl', kvk: '12345678', adres: 'Teststraat 1, 4381 AA Vlissingen' });
    const l = newLead({ naam: 'Bakkerij Jansen', email: 'jan@example.com', bron: 'Website-aanvraag' }); l.contactpersoon = 'Jan Jansen'; Store.put('leads', l);
    window.__lead = l.id; location.hash = 'financien';
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => quoteModal(window.__lead)); await p.waitForTimeout(300);
  await p.click('#quoteForm button[type=submit]'); await p.waitForTimeout(400);
  ok(await p.isVisible('[data-act="quoteOnline"]'), 'offerte opgeslagen en knop Akkoordlink maken zichtbaar');
  await p.click('[data-act="quoteOnline"]'); await p.waitForTimeout(800);
  const st = await p.evaluate(() => { const q = quotes()[0]; return { token: q.token, status: q.status, off: window.__off, fase: leadById(q.leadId).fase }; });
  ok(st.token && st.token.length >= 30, 'geheime token gemaakt');
  ok(st.status === 'verstuurd' && st.fase === 'offerte', 'offerte op verstuurd, lead op offerte');
  ok(st.off.length === 1 && JSON.parse(st.off[0].data).afzender.kvk === '12345678', 'offerte met KVK en adres naar de site gestuurd');
  ok((await p.inputValue('input[aria-label="Akkoordlink"]')).endsWith(st.token), 'link zichtbaar in HQ');
  ok(await p.isVisible('a[href^="mailto:jan%40example.com"]'), 'knop Mail naar klant aanwezig');
  ok(/wavemarrow\.nl\/akkoord\//.test(await p.textContent('.doc')), 'offertedocument noemt de akkoordlink');
  // Naar de echte (lokale) site en als klant akkoord geven
  const o = st.off[0];
  d1(`INSERT INTO offertes (token,nummer,created_at,klant,data,geldig_tot,status) VALUES (${q(o.token)},${q(o.nummer)},${q(o.created_at)},${q(o.klant)},${q(o.data)},${q(o.geldig_tot)},'open')`);
  const k = await b.newPage({ viewport: { width: 390, height: 844 } });
  await k.goto(`${DEV}/akkoord/${o.token}`);
  const txt = await k.textContent('main');
  ok(/Offerte voor Bakkerij Jansen/.test(txt) && /KVK 12345678/.test(txt) && /Teststraat 1/.test(txt), 'klant ziet offerte met KVK en adres');
  ok(/€\s?495,00/.test(txt), 'klant ziet het bedrag van pakket Start');
  await k.fill('#a-naam', 'Jan Jansen'); await k.check('#a-ok');
  await Promise.all([k.waitForNavigation(), k.click('.offer-sign button[type=submit]')]);
  ok(/Akkoord gegeven/.test(await k.textContent('main')), 'klant gaf akkoord');
  const row = d1(`SELECT status, akkoord_naam, akkoord_at FROM offertes WHERE token = ${q(o.token)}`)[0];
  ok(row.status === 'akkoord' && row.akkoord_naam === 'Jan Jansen', 'akkoord staat in D1');
  // D1-status terug naar de nagebootste connector, dan in HQ checken
  await p.evaluate(r => { Object.assign(window.__off[0], r); }, row);
  await p.click('[data-act="quoteCheck"]'); await p.waitForTimeout(800);
  const after = await p.evaluate(() => { const q = quotes()[0]; return { status: q.status, naam: q.akkoordNaam, fase: leadById(q.leadId).fase, taken: tasks().map(t => t.titel) }; });
  ok(after.status === 'akkoord' && after.naam === 'Jan Jansen', 'HQ: offerte op akkoord met naam');
  ok(after.fase === 'klant', 'HQ: lead is nu klant');
  ok(after.taken.some(t => /intake/.test(t)) && after.taken.some(t => /aanbetaling/.test(t)), 'HQ: taken voor intake en aanbetaling');
  ok(/Akkoord gegeven door/.test(await p.textContent('.modal')), 'HQ toont akkoord in de offerte');
  await p.click('[data-act="fetchSite"]').catch(() => {}); await p.waitForTimeout(500);
  ok((await p.evaluate(() => tasks().filter(t => /intake/.test(t.titel)).length)) === 1, 'nogmaals ophalen maakt geen dubbele taken');
  // Intrekken van een tweede offerte
  await p.evaluate(() => { closeModal(); quoteModal(window.__lead); }); await p.waitForTimeout(300);
  await p.click('#quoteForm button[type=submit]'); await p.waitForTimeout(300);
  await p.click('[data-act="quoteOnline"]'); await p.waitForTimeout(600);
  await p.click('[data-act="quoteWithdraw"]'); await p.waitForTimeout(600);
  const w = await p.evaluate(() => ({ q: quotes().find(x => x.ingetrokken), off: window.__off[1] }));
  ok(w.q && w.off.status === 'ingetrokken', 'intrekken zet de offerte op ingetrokken');
  ok(await p.isVisible('[data-act="quoteOnline"]'), 'na intrekken kun je een nieuwe link maken');
  ok(errs.length === 0, 'geen JS-fouten ' + errs.join(' | '));
  await b.close();
  d1("DELETE FROM offertes");
  console.log(fails ? `\n${fails} FOUT(EN)` : '\nALLE TESTS GESLAAGD'); process.exit(fails ? 1 : 0);
})();
