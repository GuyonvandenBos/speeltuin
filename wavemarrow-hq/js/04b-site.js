/* ================================================================== */
/* Website-aanvragen van wavemarrow.nl                                 */
/* Leest de D1-database van de site via jouw Cloudflare-connector      */
/* (met jouw eigen inlog, geen sleutel in deze pagina). Nieuwe         */
/* aanvragen worden lead + taak; daarna staan ze in D1 op 'in-hq'.     */
/* ================================================================== */
const SITE_DB = { account: 'f44ba17e96046fe47c68be4d7ac76f20', db: 'b01549b3-1b06-4146-aba2-3b4858816ef2' };
const CF_SERVER = 'cloudflare';
const SiteSync = { mcp: null, busy: false, error: '' };
const SOORT_NAAM = { website: 'Website', 'eigen-ontwerp': 'Eigen ontwerp', 'web-app': 'Web-app', 'app-design': 'App-design', onderhoud: 'Onderhoud', anders: 'Iets anders' };
const BUDGET_NAAM = { 'tot-1000': 'tot € 1.000', '1000-2500': '€ 1.000 – € 2.500', '2500-plus': 'meer dan € 2.500', onbekend: 'weet ik nog niet' };
const BUDGET_WAARDE = { 'tot-1000': 750, '1000-2500': 1750, '2500-plus': 2500 };

async function initSiteSync() {
  if (!(window.claude && typeof window.claude.use === 'function')) return;
  try { SiteSync.mcp = await window.claude.use('mcp'); } catch { SiteSync.mcp = null; }
  scheduleRender();
  if (!SiteSync.mcp || Store.readOnly) return;
  // Alleen vanzelf ophalen als je al toestemming gaf; anders wacht HQ op je klik.
  let st = 'unavailable';
  try { const perms = await window.claude.use('permissions'); if (perms) st = await perms.state('mcp:' + CF_SERVER); } catch { st = 'unavailable'; }
  if (st === 'granted') fetchSiteAanvragen({ auto: true });
}

function siteSyncMsg(e) {
  const code = e && e.code;
  if (code === 'server_not_connected' || code === 'server_not_found') return 'Voeg de Cloudflare-connector toe in claude.ai → Instellingen → Connectors.';
  if (code === 'needs_reauth') return 'Je Cloudflare-koppeling is verlopen. Verbind hem opnieuw in claude.ai → Instellingen → Connectors.';
  if (code === 'selection_required') return 'Kies in claude.ai welke Cloudflare-koppeling HQ moet gebruiken.';
  if (code === 'not_in_manifest' || code === 'approval_required' || code === 'consent_required') return 'HQ heeft nog geen toestemming om Cloudflare te gebruiken. Klik nog eens op Aanvragen ophalen en kies Toestaan.';
  if (code === 'blocked_by_policy') return 'Cloudflare is voor dit account geblokkeerd door een beleid.';
  if (code === 'server_unavailable' || code === 'rate_limited') return 'Cloudflare is even niet bereikbaar. Probeer het zo opnieuw.';
  if (code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') return 'Aanvragen ophalen werkt alleen als je HQ in Claude opent.';
  if (code === 'tool_error') return 'Cloudflare gaf een fout: ' + clip(String(e.message || ''), 160);
  if (code === 'bad_payload') return 'Onverwacht antwoord van Cloudflare.';
  return 'Ophalen is niet gelukt' + (e && e.message ? ': ' + clip(String(e.message), 120) : '.');
}

/* Eén SQL-opdracht op de D1-database van de site. SQL en parameters gaan als JSON mee, nooit als losse tekst. */
async function siteQuery(sql, params = []) {
  const body = JSON.stringify({ sql, params });
  const code = `async () => { const r = await cloudflare.request({ method: 'POST', path: '/accounts/${SITE_DB.account}/d1/database/${SITE_DB.db}/query', body: ${body} }); return { rows: r.result[0].results }; }`;
  const res = await SiteSync.mcp.callTool(CF_SERVER, 'execute', { code }, { cache: false });
  let p = res && res.payload;
  if (typeof p === 'string') { try { p = JSON.parse(p); } catch { throw { code: 'bad_payload' }; } }
  if (p && p.result && !p.rows) p = p.result;
  if (!p || !Array.isArray(p.rows)) throw { code: 'bad_payload' };
  return p.rows;
}

function aanvraagIsEngels(r) { return /^https?:\/\/(www\.)?wavemarrow\.com\//.test(String(r.pagina || '')); }

function leadFromAanvraag(r) {
  const contact = clip(r.naam, 80);
  const engels = aanvraagIsEngels(r);
  const notities = [
    ...(engels ? ['ENGELSTALIG: deze aanvraag kwam via wavemarrow.com. Antwoord in het Engels.'] : []),
    `Aanvraag via ${engels ? 'wavemarrow.com' : 'wavemarrow.nl'} op ${fmtDateLong(String(r.created_at || '').slice(0, 10)) || 'onbekende datum'}.`,
    `Contactpersoon: ${contact}`,
    `Wil: ${SOORT_NAAM[r.soort] || r.soort || 'onbekend'} · budget: ${BUDGET_NAAM[r.budget] || r.budget || 'onbekend'}`,
    '',
    String(r.bericht || '')
  ].join('\n');
  const l = newLead({
    naam: r.bedrijf || contact,
    email: r.email, telefoon: r.telefoon,
    bron: engels ? 'Website-aanvraag (Engels)' : 'Website-aanvraag',
    notities,
    volgendeActie: engels ? 'Reageer binnen één werkdag, in het Engels' : 'Reageer binnen één werkdag',
    volgendeDatum: today(),
    waarde: BUDGET_WAARDE[r.budget] || 0
  });
  l.siteAanvraag = num(r.id, 0);
  l.contactpersoon = contact;
  if (engels) l.taal = 'en';
  return l;
}

async function fetchSiteAanvragen({ auto = false } = {}) {
  if (SiteSync.busy) return { n: 0 };
  if (Store.readOnly) { if (!auto) toast('Je kunt hier alleen meekijken.', 'err'); return { n: 0 }; }
  if (!SiteSync.mcp) { if (!auto) toast(siteSyncMsg({ code: 'not_granted' }), 'err'); return { n: 0, fout: siteSyncMsg({ code: 'not_granted' }) }; }
  SiteSync.busy = true; SiteSync.error = ''; scheduleRender();
  try {
    const rows = await siteQuery("SELECT id, created_at, naam, email, telefoon, bedrijf, soort, budget, bericht, pagina FROM aanvragen WHERE status = 'nieuw' ORDER BY id LIMIT 50");
    let n = 0;
    const ids = [];
    for (const r of rows) {
      const id = num(r.id, 0);
      if (!id) continue;
      ids.push(id);
      if (leads().some(l => l.siteAanvraag === id)) continue; // al binnen, alleen nog afvinken in D1
      const l = Store.put('leads', leadFromAanvraag(r));
      const t = newTask({
        titel: `Reageer op de aanvraag van ${l.contactpersoon || l.naam}${l.taal === 'en' ? ' (in het Engels)' : ''}`,
        detail: `${SOORT_NAAM[r.soort] || 'Aanvraag'} via de website. Mail ${clip(r.email, 80)}${r.telefoon ? ' of bel ' + clip(r.telefoon, 40) : ''}. Bericht: ${clip(r.bericht, 400)}`,
        eigenaar: 'jij', afdeling: 'sales', leadId: l.id, due: today(), bron: 'website'
      });
      Store.put('tasks', t);
      logAct('sales', `Nieuwe website-aanvraag van ${l.contactpersoon || l.naam} binnengehaald`);
      n++;
    }
    if (ids.length) {
      const marks = ids.map(() => '?').join(',');
      await siteQuery(`UPDATE aanvragen SET status = 'in-hq', imported_at = ? WHERE id IN (${marks}) AND status = 'nieuw'`, [new Date().toISOString(), ...ids]);
    }
    const akkoorden = await checkAkkoorden();
    Store.put('meta', { id: 'sitesync', t: Date.now(), n, akkoorden });
    const msg = [n ? `${n} nieuwe aanvra${n === 1 ? 'ag' : 'gen'} van de website binnengehaald.` : '', akkoorden ? `${akkoorden} offerte${akkoorden === 1 ? '' : 's'} online geaccepteerd!` : ''].filter(Boolean).join(' ');
    if (!auto || msg) toast(msg || 'Geen nieuwe aanvragen of akkoorden op de website.');
    return { n, akkoorden };
  } catch (e) {
    SiteSync.error = siteSyncMsg(e);
    if (!auto) toast(SiteSync.error, 'err');
    console.error(e);
    return { n: 0, fout: SiteSync.error };
  } finally {
    SiteSync.busy = false;
    scheduleRender();
  }
}

function siteSyncLabel() {
  const s = Store.get('meta', 'sitesync');
  if (SiteSync.busy) return 'Bezig met ophalen…';
  if (SiteSync.error) return SiteSync.error;
  if (!SiteSync.mcp) return 'Werkt als je HQ in Claude opent, met de Cloudflare-connector.';
  return s && s.t ? 'Laatst opgehaald ' + new Date(s.t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Nog niet opgehaald.';
}

/* ================================================================== */
/* Offerte met online akkoord op wavemarrow.nl/akkoord/<token>         */
/* ================================================================== */
const AKKOORD_BASE = 'https://wavemarrow.nl/akkoord/';
const ACCEPT_BASE = 'https://wavemarrow.com/accept/';
/* Nederlandse offertes op wavemarrow.nl, Engelse op wavemarrow.com. */
const akkoordLink = (q, token = q.token) => (q.taal === 'en' ? ACCEPT_BASE : AKKOORD_BASE) + token;

function newToken() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* Momentopname van de offerte zoals de klant hem ziet. Latere wijzigingen in HQ veranderen die niet. */
function quoteSnapshot(q) {
  const p = P();
  return {
    taal: q.taal === 'en' ? 'en' : 'nl',
    nummer: q.nummer, klant: q.klant, intro: q.intro || '', notitie: q.notitie || '',
    regels: (q.regels || []).map(r => ({ omschrijving: clip(r.omschrijving, 400), bedrag: num(r.bedrag) })),
    onderhoud: num(q.onderhoud), btwStatus: p.btwStatus, werkwijze: q.taal === 'en' ? WERKWIJZE_EN : (p.voorwaarden || ''), datum: q.datum,
    afzender: {
      bedrijf: p.bedrijf, naam: [p.eigenaar, p.achternaam].filter(Boolean).join(' '),
      email: q.taal === 'en' ? String(p.email || 'guyon@wavemarrow.nl').replace(/@wavemarrow\.nl$/i, '@wavemarrow.com') : (p.email || 'guyon@wavemarrow.nl'),
      telefoon: p.telefoon || '', adres: p.adres || '',
      kvk: p.kvk || '', btwnummer: p.btwnummer || '', domein: p.domein || ''
    }
  };
}

async function publishQuoteOnline(id) {
  const q = Store.get('quotes', id);
  if (!q || q.token && !q.ingetrokken) return;
  if (Store.readOnly) { toast('Je kunt hier alleen meekijken.', 'err'); return; }
  if (!SiteSync.mcp) { toast(siteSyncMsg({ code: 'not_granted' }), 'err'); return; }
  if (q.geldigTot && q.geldigTot < today()) { toast('Deze offerte is verlopen. Maak een nieuwe met een latere geldigheidsdatum.', 'err'); return; }
  if (!(q.regels || []).length) { toast('Deze offerte heeft nog geen regels.', 'err'); return; }
  SiteSync.busy = true; scheduleRender();
  const token = newToken();
  try {
    await siteQuery("INSERT INTO offertes (token, nummer, created_at, klant, data, geldig_tot, status) VALUES (?, ?, ?, ?, ?, ?, 'open')",
      [token, q.nummer, new Date().toISOString(), q.klant, JSON.stringify(quoteSnapshot(q)), q.geldigTot || addDays(today(), 30)]);
    Store.edit('quotes', id, x => { x.token = token; x.ingetrokken = false; x.onlineOp = Date.now(); });
    if (q.status === 'concept') setQuoteStatus(id, 'verstuurd');
    logAct('financien', `Akkoordlink gemaakt voor offerte ${q.nummer} (${q.klant})`, 'jij');
    await copyText(akkoordLink(q, token), 'Akkoordlink');
  } catch (e) {
    toast('Akkoordlink maken lukte niet. ' + siteSyncMsg(e), 'err');
    console.error(e);
  } finally {
    SiteSync.busy = false; scheduleRender();
    viewQuote(id);
  }
}

async function withdrawQuoteOnline(id) {
  const q = Store.get('quotes', id);
  if (!q || !q.token || q.ingetrokken || q.status === 'akkoord') return;
  if (!SiteSync.mcp) { toast(siteSyncMsg({ code: 'not_granted' }), 'err'); return; }
  try {
    await siteQuery("UPDATE offertes SET status = 'ingetrokken' WHERE token = ? AND status = 'open'", [q.token]);
    // Misschien gaf de klant net akkoord: lees de echte status terug.
    const rows = await siteQuery('SELECT status, akkoord_naam, akkoord_at FROM offertes WHERE token = ?', [q.token]);
    const r = rows[0];
    if (r && r.status === 'akkoord') { markAkkoord(q, r); toast('Te laat: de klant had al akkoord gegeven.', 'err'); }
    else { Store.edit('quotes', id, x => { x.ingetrokken = true; }); toast('Akkoordlink ingetrokken. De klant ziet nu dat de offerte niet meer geldig is.'); }
  } catch (e) {
    toast('Intrekken lukte niet. ' + siteSyncMsg(e), 'err');
  }
  viewQuote(id);
}

function markAkkoord(q, r) {
  Store.edit('quotes', q.id, x => { x.akkoordNaam = clip(r.akkoord_naam, 100); x.akkoordAt = r.akkoord_at || ''; });
  setQuoteStatus(q.id, 'akkoord');
  const wie = clip(r.akkoord_naam, 60) || q.klant;
  for (const t of [
    { titel: `Plan de intake met ${q.klant}`, detail: `${wie} gaf online akkoord op offerte ${q.nummer}. Bel of mail binnen één werkdag om de intake te plannen en vraag teksten, foto's en logo op.` },
    { titel: `Stuur de factuur voor de aanbetaling aan ${q.klant}`, detail: `50% van ${eur2(quoteTotal(q))} (excl. btw), betaaltermijn 14 dagen. Offerte ${q.nummer}.` }
  ]) {
    const task = newTask({ ...t, eigenaar: 'jij', afdeling: t.titel.startsWith('Stuur') ? 'financien' : 'sales', leadId: q.leadId, due: today(), bron: 'website' });
    if (!isDuplicateTask(task)) Store.put('tasks', task);
  }
  if (P().reviewLink) {
    const rt = newTask({ titel: `Vraag ${q.klant} om een Google-review`, detail: 'Na de oplevering: gebruik de knop "Vraag om een review" bij de lead. Reviews helpen het meest om hoger in Google Maps te komen.', eigenaar: 'jij', afdeling: 'marketing', leadId: q.leadId, due: addDays(today(), 21), bron: 'website' });
    if (!isDuplicateTask(rt)) Store.put('tasks', rt);
  }
  const vt = newTask({ titel: `Vraag ${q.klant} om een doorverwijzing`, detail: 'Drie tot vier weken na de oplevering: gebruik de knop "Vraag om doorverwijzing" bij de lead. Teksten en beloning staan bij Aanloop.', eigenaar: 'jij', afdeling: 'sales', leadId: q.leadId, due: addDays(today(), 35), bron: 'website' });
  if (!isDuplicateTask(vt)) Store.put('tasks', vt);
  logAct('financien', `${wie} gaf online akkoord op offerte ${q.nummer} (${eur(quoteTotal(q))})`);
}

/* Haalt de status op van offertes die online wachten op akkoord. Geeft het aantal nieuwe akkoorden terug. */
async function checkAkkoorden() {
  const open = quotes().filter(q => q.token && !q.ingetrokken && q.status !== 'akkoord');
  if (!open.length) return 0;
  const rows = await siteQuery(`SELECT token, status, akkoord_naam, akkoord_at FROM offertes WHERE token IN (${open.map(() => '?').join(',')})`, open.map(q => q.token));
  let n = 0;
  for (const r of rows) {
    if (r.status !== 'akkoord') continue;
    const q = open.find(x => x.token === r.token);
    if (!q) continue;
    markAkkoord(q, r);
    n++;
  }
  return n;
}

function quoteOnlineHtml(q) {
  const link = q.token ? akkoordLink(q) : '';
  const lead = leadById(q.leadId);
  const box = inner => `<div style="border:1px solid var(--line);border-radius:10px;padding:14px;display:grid;gap:10px;background:var(--surface)">${inner}</div>`;
  if (q.status === 'akkoord' && q.akkoordNaam) {
    return box(`<div class="row" style="justify-content:space-between"><span class="pill ok">${icon('check')}Online akkoord</span><a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">${icon('ext')}Bekijk</a></div>
      <p>Akkoord gegeven door <strong>${esc(q.akkoordNaam)}</strong>${q.akkoordAt ? ' op ' + esc(new Date(q.akkoordAt).toLocaleString('nl-NL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) : ''}. De taken voor de intake en de aanbetaling staan klaar.</p>`);
  }
  if (!q.token || q.ingetrokken) {
    return box(`<div><strong>Laat je klant online akkoord geven</strong><p class="small muted" style="margin-top:4px">HQ zet deze offerte op wavemarrow.nl met een persoonlijke, geheime link. Je klant leest hem, ziet je algemene voorwaarden en geeft akkoord met één klik. Jij krijgt een mail en HQ zet de lead op klant.${!P().kvk ? ' Tip: vul eerst je KVK-nummer en adres in bij Instellingen.' : ''}</p></div>
      <div class="row"><button class="btn primary" data-act="quoteOnline" data-id="${esc(q.id)}" ${SiteSync.busy || !SiteSync.mcp || Store.readOnly ? 'disabled' : ''}>${icon('arrow')}${q.ingetrokken ? 'Nieuwe akkoordlink maken' : 'Akkoordlink maken'}</button>${!SiteSync.mcp ? `<span class="small muted">${esc(siteSyncMsg({ code: 'not_granted' }))}</span>` : ''}</div>`);
  }
  const wie = lead && lead.contactpersoon ? lead.contactpersoon : q.klant;
  const subject = q.taal === 'en' ? `Quote ${q.nummer} from ${P().bedrijf}` : `Offerte ${q.nummer} van ${P().bedrijf}`;
  const body = q.taal === 'en'
    ? `Hi ${wie},\n\nHere is my quote. You can view it and accept it online right away through this link:\n${link}\n\nAny questions? Just call or email me.\n\nBest regards,\n${P().eigenaar}`
    : `Beste ${wie},\n\nHierbij mijn offerte. Je kunt hem bekijken en direct online akkoord geven via deze link:\n${link}\n\nVragen? Bel of mail me gerust.\n\nGroet,\n${P().eigenaar}`;
  const mail = lead && lead.email ? `<a class="btn sm" href="mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">${icon('doc')}Mail naar ${esc(lead.email)}</a>` : '';
  return box(`<div class="row" style="justify-content:space-between"><span class="pill warn">Wacht op akkoord${q.taal === 'en' ? ' · English' : ''}</span><span class="small muted">Geldig t/m ${esc(fmtDateLong(q.geldigTot))}</span></div>
    <input class="input mono" readonly value="${esc(link)}" aria-label="Akkoordlink">
    <div class="row" style="gap:6px"><button class="btn sm primary" data-act="quoteCopyLink" data-id="${esc(q.id)}">${icon('copy')}Kopieer link</button>${mail}<a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">${icon('ext')}Bekijk als klant</a><button class="btn sm" data-act="quoteCheck" data-id="${esc(q.id)}" ${SiteSync.busy ? 'disabled' : ''}>Status checken</button><button class="btn sm ghost danger" data-act="quoteWithdraw" data-id="${esc(q.id)}">Intrekken</button></div>`);
}

/* Reviewverzoek voor een klant, in de taal van de klant */
function reviewText(l) {
  const wie = l.contactpersoon || l.naam, link = P().reviewLink;
  return l.taal === 'en'
    ? `Hi ${wie},\n\nThank you for working with me! If you are happy with your new website, would you leave a short review on Google? It takes a minute and helps me a lot:\n${link}\n\nThanks!\n${P().eigenaar}`
    : `Hoi ${wie},\n\nBedankt voor de fijne samenwerking! Ben je tevreden over je nieuwe website? Dan zou ik het heel fijn vinden als je een korte review achterlaat op Google. Het kost je een minuutje en helpt mij enorm:\n${link}\n\nAlvast bedankt!\n${P().eigenaar}`;
}
function reviewMailto(l) {
  const subject = l.taal === 'en' ? 'Would you leave a short review?' : 'Wil je een korte review achterlaten?';
  return `mailto:${encodeURIComponent(l.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(reviewText(l))}`;
}
