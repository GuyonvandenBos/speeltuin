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

function leadFromAanvraag(r) {
  const contact = clip(r.naam, 80);
  const notities = [
    `Aanvraag via wavemarrow.nl op ${fmtDateLong(String(r.created_at || '').slice(0, 10)) || 'onbekende datum'}.`,
    `Contactpersoon: ${contact}`,
    `Wil: ${SOORT_NAAM[r.soort] || r.soort || 'onbekend'} · budget: ${BUDGET_NAAM[r.budget] || r.budget || 'onbekend'}`,
    '',
    String(r.bericht || '')
  ].join('\n');
  const l = newLead({
    naam: r.bedrijf || contact,
    email: r.email, telefoon: r.telefoon,
    bron: 'Website-aanvraag',
    notities,
    volgendeActie: 'Reageer binnen één werkdag',
    volgendeDatum: today(),
    waarde: BUDGET_WAARDE[r.budget] || 0
  });
  l.siteAanvraag = num(r.id, 0);
  l.contactpersoon = contact;
  return l;
}

async function fetchSiteAanvragen({ auto = false } = {}) {
  if (SiteSync.busy) return { n: 0 };
  if (Store.readOnly) { if (!auto) toast('Je kunt hier alleen meekijken.', 'err'); return { n: 0 }; }
  if (!SiteSync.mcp) { if (!auto) toast(siteSyncMsg({ code: 'not_granted' }), 'err'); return { n: 0, fout: siteSyncMsg({ code: 'not_granted' }) }; }
  SiteSync.busy = true; SiteSync.error = ''; scheduleRender();
  try {
    const rows = await siteQuery("SELECT id, created_at, naam, email, telefoon, bedrijf, soort, budget, bericht FROM aanvragen WHERE status = 'nieuw' ORDER BY id LIMIT 50");
    let n = 0;
    const ids = [];
    for (const r of rows) {
      const id = num(r.id, 0);
      if (!id) continue;
      ids.push(id);
      if (leads().some(l => l.siteAanvraag === id)) continue; // al binnen, alleen nog afvinken in D1
      const l = Store.put('leads', leadFromAanvraag(r));
      const t = newTask({
        titel: `Reageer op de aanvraag van ${l.contactpersoon || l.naam}`,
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
    Store.put('meta', { id: 'sitesync', t: Date.now(), n });
    if (!auto || n) toast(n ? `${n} nieuwe aanvra${n === 1 ? 'ag' : 'gen'} van de website binnengehaald.` : 'Geen nieuwe aanvragen op de website.');
    return { n };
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
