// Test van de koppeling HQ <-> website-aanvragen met een nagebootste Cloudflare-connector. Gebruik: bash build.sh && NODE_PATH=$(npm root -g) node tools/test-site-sync.js
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FOUT ') + m); if (!c) fails++; };
const mock = ({ perm = 'granted', fail = null, failUpdateOnce = false } = {}) => `
  window.__rows = [
    { id: 1, created_at: '2026-12-01T06:16:23.169Z', naam: 'Jan Jansen', email: 'jan@example.com', telefoon: '0612345678', bedrijf: 'Bakkerij Jansen', soort: 'web-app', budget: '1000-2500', bericht: 'Ik wil <b>bestellen</b> via mijn site.', status: 'nieuw' },
    { id: 2, created_at: '2026-12-01T07:00:00.000Z', naam: 'Sara', email: 'sara@example.com', telefoon: '', bedrijf: '', soort: 'website', budget: 'onbekend', bericht: 'A new site please.', pagina: 'https://wavemarrow.com/contact/', status: 'nieuw' }
  ];
  window.__calls = []; let updFail = ${failUpdateOnce};
  const mcp = { async callTool(server, tool, input) {
    window.__calls.push({ server, tool });
    ${fail ? `throw { code: '${fail}', message: 'x' };` : ''}
    const m = input.code.match(/body: (\\{.*\\}) \\}\\); return/); const { sql, params } = JSON.parse(m[1]);
    if (/^SELECT/.test(sql)) return { content: [], payload: { rows: window.__rows.filter(r => r.status === 'nieuw').map(({ status, ...r }) => r) } };
    if (/^UPDATE/.test(sql)) { if (updFail) { updFail = false; throw { code: 'server_unavailable', retryable: true, message: 'down' }; }
      const ids = params.slice(1); window.__rows.forEach(r => { if (ids.includes(r.id) && r.status === 'nieuw') { r.status = 'in-hq'; r.imported_at = params[0]; } }); return { content: [], payload: { rows: [] } }; }
    throw { code: 'tool_error', message: 'onbekende sql' };
  } };
  window.claude = { use: async n => n === 'mcp' ? mcp : n === 'permissions' ? { state: async () => '${perm}' } : null };`;

(async () => {
  const b = await chromium.launch();
  // 1. Automatisch ophalen bij toestemming
  let ctx = await b.newContext(); let p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(mock());
  await p.goto(FILE); await p.waitForTimeout(1200);
  await p.evaluate(() => { location.hash = 'leads'; }); await p.waitForTimeout(500);
  let st = await p.evaluate(() => ({ leads: leads().map(l => ({ naam: l.naam, bron: l.bron, sid: l.siteAanvraag, waarde: l.waarde, actie: l.volgendeActie, datum: l.volgendeDatum, notities: l.notities })), tasks: tasks().map(t => ({ titel: t.titel, eig: t.eigenaar, due: t.due, lead: !!t.leadId })), rows: window.__rows.map(r => r.status), today: today() }));
  ok(st.leads.length === 2, `automatisch 2 leads aangemaakt (${st.leads.length})`);
  const jan = st.leads.find(l => l.sid === 1);
  ok(jan && jan.naam === 'Bakkerij Jansen' && jan.bron === 'Website-aanvraag' && jan.waarde === 1750, 'lead heeft bedrijfsnaam, bron en waarde');
  ok(jan && jan.actie === 'Reageer binnen één werkdag' && jan.datum === st.today, 'vervolgactie vandaag');
  ok(jan && /Contactpersoon: Jan Jansen/.test(jan.notities) && /Web-app/.test(jan.notities) && /€ 1\.000 – € 2\.500/.test(jan.notities), 'notities met contact, soort en budget');
  ok(st.leads.some(l => l.sid === 2 && l.naam === 'Sara'), 'zonder bedrijf wordt de naam gebruikt');
  ok(st.leads.some(l => l.sid === 2 && /Engels/.test(l.bron) && /ENGELSTALIG/.test(l.notities) && /Engels/.test(l.actie)), 'aanvraag via wavemarrow.com gemarkeerd als Engelstalig');
  ok(st.tasks.some(t => /\(in het Engels\)/.test(t.titel)), 'taak zegt: antwoord in het Engels');
  ok(!/Engels/.test(jan.bron), 'Nederlandse aanvraag niet als Engels gemarkeerd');
  ok(st.tasks.filter(t => t.eig === 'jij' && t.due === st.today && t.lead).length === 2, 'twee taken voor jou, vandaag, gekoppeld aan de lead');
  ok(st.rows.every(s => s === 'in-hq'), 'aanvragen in D1 op in-hq gezet');
  const html = await p.content();
  ok(!/<b>bestellen<\/b>/.test(html), 'HTML uit het bericht wordt niet uitgevoerd');
  ok(await p.isVisible('[data-act="fetchSite"]'), 'knop Aanvragen ophalen staat bij Leads');
  ok(/Laatst opgehaald/.test(await p.textContent('#siteSyncStatus')), 'statusregel toont laatst opgehaald');
  // 2. Nog eens klikken: niets nieuws
  await p.click('[data-act="fetchSite"]'); await p.waitForTimeout(600);
  ok((await p.evaluate(() => leads().length)) === 2, 'opnieuw ophalen maakt geen dubbele leads');
  ok(/Geen nieuwe aanvragen/.test(await p.textContent('body')), 'melding: geen nieuwe aanvragen');
  // 3. Nieuwe aanvraag + werkdag haalt hem op
  await p.evaluate(() => window.__rows.push({ id: 3, created_at: '2026-12-01T08:00:00Z', naam: 'Piet', email: 'piet@example.com', telefoon: '', bedrijf: 'Garage Piet', soort: 'website', budget: 'tot-1000', bericht: 'Hoi', status: 'nieuw' }));
  await p.evaluate(() => { location.hash = 'vandaag'; }); await p.waitForTimeout(300);
  await p.evaluate(() => startWerkdag()); await p.waitForTimeout(1500);
  ok((await p.evaluate(() => leads().some(l => l.siteAanvraag === 3))), 'werkdag haalt nieuwe aanvraag op');
  ok(/1 nieuwe aanvraag van de website binnengehaald/.test(await p.textContent('body')), 'werkdag toont stap met aanvraag');
  ok(errs.length === 0, 'geen JS-fouten ' + errs.join(' | '));
  await ctx.close();

  // 4. Zonder toestemming: niet vanzelf, wel op klik
  ctx = await b.newContext(); p = await ctx.newPage();
  await p.addInitScript(mock({ perm: 'prompt' }));
  await p.goto(FILE + '#leads'); await p.waitForTimeout(1200);
  ok((await p.evaluate(() => window.__calls.length)) === 0, 'zonder toestemming geen automatische aanroep');
  await p.evaluate(() => { location.hash = 'leads'; }); await p.waitForTimeout(300);
  await p.evaluate(() => fetchSiteAanvragen()); await p.waitForTimeout(500);
  ok((await p.evaluate(() => leads().length)) === 2, 'op klik wel opgehaald');
  await ctx.close();

  // 5. Update mislukt: lead blijft, volgende keer geen dubbele
  ctx = await b.newContext(); p = await ctx.newPage();
  await p.addInitScript(mock({ failUpdateOnce: true }));
  await p.goto(FILE); await p.waitForTimeout(1200);
  let n1 = await p.evaluate(() => leads().length);
  await p.evaluate(() => fetchSiteAanvragen()); await p.waitForTimeout(500);
  const r5 = await p.evaluate(() => ({ n: leads().length, t: tasks().length, rows: window.__rows.map(r => r.status) }));
  ok(n1 === 2 && r5.n === 2 && r5.t === 2 && r5.rows.every(s => s === 'in-hq'), `na mislukte afvinking geen dubbele leads/taken (${n1}/${r5.n}/${r5.t})`);
  await ctx.close();

  // 6. Foutcodes
  for (const [code, re] of [['server_not_connected', /Connectors/], ['needs_reauth', /verlopen/], ['not_in_manifest', /toestemming/]]) {
    ctx = await b.newContext(); p = await ctx.newPage();
    await p.addInitScript(mock({ perm: 'prompt', fail: code }));
    await p.goto(FILE + '#leads'); await p.waitForTimeout(1000);
    await p.evaluate(() => { Store.put('meta', clone(DEFAULT_PROFILE)); location.hash = 'leads'; }); await p.waitForTimeout(300);
    await p.click('[data-act="fetchSite"]'); await p.waitForTimeout(500);
    ok(re.test(await p.textContent('#siteSyncStatus')), `fout ${code} geeft passende uitleg`);
    await ctx.close();
  }
  // 7. Buiten Claude
  ctx = await b.newContext(); p = await ctx.newPage();
  await p.goto(FILE + '#leads'); await p.waitForTimeout(800);
  await p.evaluate(() => { Store.put('meta', clone(DEFAULT_PROFILE)); location.hash = 'leads'; }); await p.waitForTimeout(300);
  ok(/in Claude opent/.test(await p.textContent('#siteSyncStatus')), 'buiten Claude: uitleg in statusregel');
  // pakketten
  await p.evaluate(() => { location.hash = 'financien'; }); await p.waitForTimeout(300);
  ok(/Eigen ontwerp/.test(await p.textContent('body')), 'pakket Eigen ontwerp zichtbaar');
  await p.evaluate(() => Store.put('meta', { ...clone(DEFAULT_PROFILE), pakketten: [{ id: 'start', naam: 'Start', prijs: 495, omschrijving: '' }, { id: 'pro', naam: 'Pro', prijs: 1750, omschrijving: 'oud' }] }));
  ok((await p.evaluate(() => P().pakketten[1].naam)) === 'Eigen ontwerp', 'oud standaardpakket Pro wordt Eigen ontwerp');
  await ctx.close();
  await b.close();
  console.log(fails ? `\n${fails} FOUT(EN)` : '\nALLE TESTS GESLAAGD'); process.exit(fails ? 1 : 0);
})();
