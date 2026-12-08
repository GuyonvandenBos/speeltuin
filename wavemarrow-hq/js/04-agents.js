/* ================================================================== */
/* De agents: elke functie probeert Claude en valt terug op sjablonen  */
/* ================================================================== */
const busy = {};          // sleutel -> true terwijl iets genereert
function setBusy(k, v) { if (v) busy[k] = true; else delete busy[k]; scheduleRender(); }

async function withFallback(aiFn, fallbackFn, { onFallbackMsg = true } = {}) {
  if (!AI.ok()) return { ...(await fallbackFn()), bron: 'sjabloon' };
  try {
    const r = await aiFn();
    return { ...r, bron: 'ai' };
  } catch (e) {
    if (e && e.code === 'cancelled') throw e;
    if (onFallbackMsg) toast(aiErrMsg(e) + ' Ik gebruik een sjabloon.', 'err');
    return { ...(await fallbackFn()), bron: 'sjabloon', fout: aiErrMsg(e) };
  }
}

/* ---------- Sales: pitch schrijven ---------- */
async function genPitch(lead, opts = {}) {
  return withFallback(async () => {
    const prompt = `Je bent de sales-agent van een jong webdesignbedrijf. Schrijf drie korte, persoonlijke benaderingen voor deze lead.

${companyContext()}

LEAD:
${leadBrief(lead)}
${leadHeeftDemo(lead) ? 'Er is al een demo-site voor deze lead gebouwd; verwijs ernaar ("ik heb al iets voor jullie gemaakt").' : 'Er is nog geen demo; bied aan er vrijblijvend een te maken.'}

${STYLE_RULES}

Geef precies dit JSON-object terug:
{"bezoek": "wat ik letterlijk zeg als ik binnenloop (max 120 woorden, met een vraag om de demo te laten zien)", "dm": "Instagram- of WhatsApp-bericht (max 60 woorden)", "onderwerp": "onderwerpregel voor de e-mail", "email": "korte e-mail (max 140 woorden) ondertekend met de naam van de eigenaar"}`;
    const j = await AI.json(prompt, { signal: opts.signal });
    if (!j || typeof j !== 'object' || !j.bezoek || !j.dm || !j.email) throw { code: 'invalid_json' };
    return { bezoek: clip(j.bezoek, 2000), dm: clip(j.dm, 1000), onderwerp: clip(j.onderwerp || `Een website voor ${lead.naam}`, 140), email: clip(j.email, 3000) };
  }, () => pitchTemplate(lead), opts);
}
async function runPitch(leadId, opts = {}) {
  const l = leadById(leadId);
  if (!l) return null;
  const r = await genPitch(l, opts);
  Store.edit('leads', leadId, x => {
    x.pitch = { bezoek: r.bezoek, dm: r.dm, onderwerp: r.onderwerp, email: r.email, bron: r.bron, datum: today() };
    x.bijgewerkt = Date.now();
  });
  logAct('sales', `Pitch geschreven voor ${l.naam}${r.bron === 'sjabloon' ? ' (sjabloon)' : ''}`);
  return r;
}

/* ---------- Studio: demo-site bouwen ---------- */
function extractHtml(t) {
  let s = String(t || '');
  const f = s.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (f) s = f[1];
  const a = s.search(/<!doctype html|<html/i);
  const b = s.toLowerCase().lastIndexOf('</html>');
  if (a < 0 || b < a) throw { code: 'invalid_json', message: 'Geen HTML-document in het antwoord' };
  s = s.slice(a, b + 7);
  s = s.replace(/<script[\s\S]*?<\/script\s*>/gi, '').replace(/<script\b[^>]*>/gi, '').replace(/\son[a-z]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '');
  if (s.length > 220000) throw { code: 'prompt_too_large', message: 'Site te groot' };
  return s;
}
async function genSite(input, opts = {}) {
  return withFallback(async () => {
    const b = BRANCHE_CONTENT[input.branche] || BRANCHE_CONTENT.overig;
    const stijl = { licht: 'licht en vriendelijk: witte basis, één warme accentkleur', donker: 'donker en strak: bijna zwarte basis, gebroken wit, gouden accent', fel: 'fel en opvallend: limegroen vlak in de hero, zwart en wit' }[input.stijl] || 'licht en vriendelijk';
    const prompt = `Je bent de studio-agent van webdesignbureau ${P().bedrijf}. Bouw een overtuigende demo-website (one-page) om aan deze ondernemer te laten zien.

GEGEVENS:
Bedrijfsnaam: ${input.naam}
Branche: ${BRANCHE_NAAM[input.branche] || input.branche}
${input.plaats ? 'Plaats: ' + input.plaats : ''}
${input.telefoon ? 'Telefoon: ' + input.telefoon : 'Telefoon: onbekend, gebruik [telefoonnummer]'}
${input.email ? 'E-mail: ' + input.email : ''}
${input.adres ? 'Adres: ' + input.adres : ''}
${safeUrl(input.boekingslink) ? 'Bestaand boekingssysteem (alle afspraak-knoppen linken hierheen): ' + safeUrl(input.boekingslink) : ''}
${input.diensten ? 'Diensten: ' + input.diensten : 'Diensten: kies passende standaarddiensten voor deze branche, zoals ' + b.diensten.map(d => d[0]).join(', ')}
${input.extra ? 'Extra wensen: ' + input.extra : ''}
Stijl: ${stijl}.

EISEN:
- Eén compleet HTML-document met alle CSS inline in <style>. Geen JavaScript, geen externe afbeeldingen; gebruik CSS-vormen en kleurvlakken voor beeld. Google Fonts via <link> mag.
- Mobiel eerst, responsief, toegankelijk (goede contrasten), lang="nl".
- Secties: header met naam en hoofdknop, hero met sterke kop, diensten, over ons, openingstijden, contact met grote belknop of boekknop, footer.
- Footer bevat letterlijk: "Voorbeeldontwerp door ${P().bedrijf}. Teksten en foto's vullen we samen met jou in."
- ${STYLE_RULES} Verzin dus geen reviews, klantaantallen, jaartallen of prijzen. Openingstijden als [tijden].

Antwoord met alleen het HTML-document, beginnend met <!doctype html>.`;
    const t = await AI.text(prompt, { signal: opts.signal, onText: opts.onText });
    return { html: extractHtml(t) };
  }, () => ({ html: siteTemplate(input) }), opts);
}
function siteInputFromLead(l, extra = {}) {
  return { naam: l.naam, branche: l.branche, plaats: l.plaats, telefoon: l.telefoon, email: l.email, adres: l.adres, boekingslink: l.boekingslink, website: l.website, instagram: l.instagram, notities: l.notities, diensten: '', stijl: 'licht', extra: '', ...extra };
}
async function runSite(input, leadId, opts = {}) {
  const r = await genSite(input, opts);
  const site = {
    id: uid('s'), leadId: leadId && leadById(leadId) ? leadId : null, naam: clip(input.naam, 80), branche: input.branche,
    stijl: input.stijl, html: r.html, bron: r.bron, aangemaakt: Date.now()
  };
  Store.put('sites', site);
  if (site.leadId) Store.edit('leads', site.leadId, x => { x.siteId = site.id; x.bijgewerkt = Date.now(); });
  logAct('studio', `Demo-site gebouwd voor ${site.naam}${r.bron === 'sjabloon' ? ' (sjabloon)' : ''}`);
  return site;
}

/* ---------- Studio via Claude Code ---------- */
/* Claude Code bouwt de demo in de repo (demos/<slug>/index.html) en opent een PR.
   Na het mergen staat hij live op GitHub Pages. HQ maakt de opdracht en de startlink. */
const DEMO_REPO = 'GuyonvandenBos/speeltuin';
const DEMO_PAGES = 'https://guyonvandenbos.github.io/speeltuin/demos/';
const siteKlaar = s => !!s && (s.bouw !== 'code' || s.status === 'klaar');
const leadHeeftDemo = l => !!(l && l.siteId && siteKlaar(Store.get('sites', l.siteId)));
function demoSlug(naam, plaats) {
  const base = slug([naam, plaats].filter(Boolean).join(' ')).slice(0, 48).replace(/-$/, '') || 'demo';
  const taken = new Set(sites().map(s => s.slug).filter(Boolean));
  let s = base, i = 2;
  while (taken.has(s)) s = `${base}-${i++}`;
  return s;
}
function codeBrief(input, slugNaam) {
  const b = BRANCHE_CONTENT[input.branche] || BRANCHE_CONTENT.overig;
  const stijl = { licht: 'licht en vriendelijk: witte basis, één warme accentkleur', donker: 'donker en strak: bijna zwarte basis, gebroken wit, gouden accent', fel: 'fel en opvallend: limegroen vlak in de hero, zwart en wit' }[input.stijl] || 'licht en vriendelijk';
  const regels = [
    `Bouw een demo-website voor een lead van ${P().bedrijf}. Volg demos/README.md in deze repo.`,
    '',
    `Map: demos/${slugNaam}/ (index.html plus eventuele assets)`,
    `Live na merge: ${DEMO_PAGES}${slugNaam}/`,
    '',
    'GEGEVENS',
    `Bedrijfsnaam: ${input.naam}`,
    `Branche: ${BRANCHE_NAAM[input.branche] || input.branche}`,
    input.plaats ? `Plaats: ${input.plaats}` : null,
    `Telefoon: ${input.telefoon || 'onbekend, gebruik [telefoonnummer]'}`,
    input.email ? `E-mail: ${input.email}` : null,
    input.adres ? `Adres: ${input.adres}` : null,
    input.website ? `Huidige website (bekijk voor echte gegevens): ${input.website}` : null,
    input.instagram ? `Instagram: ${input.instagram}` : null,
    safeUrl(input.boekingslink) ? `Boekingssysteem (alle afspraakknoppen linken hierheen): ${safeUrl(input.boekingslink)}` : null,
    `Diensten: ${input.diensten ? String(input.diensten).split(/\n+/).map(x => x.trim()).filter(Boolean).join(', ') : 'kies passende diensten, zoals ' + b.diensten.map(d => d[0]).join(', ')}`,
    `Stijl: ${stijl}`,
    input.extra ? `Extra wensen: ${input.extra}` : null,
    input.notities ? `Notities over de lead: ${clip(String(input.notities).replace(/\s+/g, ' '), 500)}` : null,
    '',
    'Zoek eerst online naar het bedrijf (Google Maps, socials) voor echte openingstijden, adres en sfeer. Verzin geen reviews, jaartallen of prijzen; gebruik [vierkante haken] voor wat ontbreekt.',
    'Werk op een nieuwe branch en open een draft-PR. Zet in je laatste bericht de live-URL.'
  ];
  return regels.filter(x => x !== null).join('\n');
}
const codeLink = prompt => `https://claude.ai/code?prompt=${encodeURIComponent(prompt)}&repositories=${encodeURIComponent(DEMO_REPO)}`;
function prepareCodeSite(input, leadId) {
  const s = demoSlug(input.naam, input.plaats);
  const site = {
    id: uid('s'), leadId: leadId && leadById(leadId) ? leadId : null, naam: clip(input.naam, 80), branche: input.branche,
    stijl: input.stijl, html: '', bron: 'code', bouw: 'code', status: 'wacht', slug: s, url: `${DEMO_PAGES}${s}/`,
    prompt: codeBrief(input, s), aangemaakt: Date.now()
  };
  Store.put('sites', site);
  if (site.leadId) Store.edit('leads', site.leadId, x => { x.siteId = site.id; x.bijgewerkt = Date.now(); });
  logAct('studio', `Opdracht voor Claude Code klaargezet: demo voor ${site.naam}`);
  return site;
}

/* ---------- Marketing: content ---------- */
async function genPosts(n = 3, opts = {}) {
  return withFallback(async () => {
    const prompt = `Je bent de marketing-agent van ${P().bedrijf}. Schrijf ${n} posts voor de eigen kanalen van het bedrijf (Instagram, LinkedIn en Google Bedrijfsprofiel), om lokale ondernemers als klant te winnen. Wissel de kanalen en invalshoeken af (tips, achter de schermen, werkwijze, aanbod, mijlpaal).

${companyContext()}

${STYLE_RULES} Noem geen klanten bij naam tenzij ze in de context als klant staan. Instagram mag 3-5 hashtags hebben.

Geef een JSON-array van precies ${n} objecten: [{"kanaal": "instagram" | "linkedin" | "google", "thema": "kort thema", "tekst": "de volledige post"}]`;
    const arr = await AI.json(prompt, { signal: opts.signal });
    if (!Array.isArray(arr)) throw { code: 'invalid_json' };
    const out = arr.filter(x => x && x.tekst).slice(0, n).map(x => ({ kanaal: KANALEN[x.kanaal] ? x.kanaal : 'instagram', thema: clip(x.thema || 'Post', 60), tekst: clip(x.tekst, 2200) }));
    if (!out.length) throw { code: 'invalid_json' };
    return { items: out };
  }, () => ({ items: postTemplates(n) }), opts);
}
async function runPosts(n = 3, opts = {}) {
  const r = await genPosts(n, opts);
  for (const it of r.items) Store.put('posts', { id: uid('p'), ...it, status: 'idee', bron: r.bron, aangemaakt: Date.now() });
  logAct('marketing', `${r.items.length} posts geschreven${r.bron === 'sjabloon' ? ' (sjablonen)' : ''}`);
  return r.items;
}

/* ---------- CEO: strategisch advies ---------- */
async function genAdvies(vraag, opts = {}) {
  return withFallback(async () => {
    const prompt = `Je bent de CEO-agent en zakelijke sparringpartner van de eigenaar van ${P().bedrijf}. ${vraag ? 'Beantwoord deze vraag: "' + vraag + '"' : 'Schrijf een kort strategisch memo: waar staat het bedrijf, wat zijn de drie belangrijkste prioriteiten voor de komende twee weken, en welk risico moet de eigenaar in de gaten houden?'}

${companyContext()}

${STYLE_RULES} Wees concreet en eerlijk, gebaseerd op de cijfers. Maximaal 300 woorden. Gebruik korte kopjes op een eigen regel en genummerde punten waar het helpt; geen markdown-tekens zoals # of **.`;
    const t = await AI.text(prompt, { signal: opts.signal, onText: opts.onText });
    return { tekst: clip(t.replace(/\*\*/g, '').replace(/^#+\s*/gm, ''), 4000) };
  }, () => ({ tekst: adviesTemplate() }), opts);
}

/* ---------- Leads importeren ---------- */
function parseLeadLines(text) {
  return String(text || '').split(/\n+/).map(r => r.trim()).filter(Boolean).slice(0, 60).map(r => {
    const parts = r.split(/\t|;|\s\|\s|,/).map(x => x.trim()).filter(Boolean);
    const naam = parts[0] || r;
    const rest = parts.slice(1);
    const telefoon = rest.find(x => /^\+?[\d\s()-]{8,}$/.test(x)) || '';
    const website = rest.find(x => /^(https?:\/\/|www\.)|\.(nl|com|be|eu)\b/i.test(x)) || '';
    const brancheTxt = rest.find(x => guessBranche(x) !== 'overig') || '';
    const plaats = rest.find(x => x !== telefoon && x !== website && x !== brancheTxt && /^[A-Za-zÀ-ÿ' -]{2,40}$/.test(x)) || '';
    return { naam, branche: guessBranche(brancheTxt || naam), plaats, telefoon, website, webStatus: website ? 'onbekend' : 'geen' };
  });
}
async function parseLeads(text, opts = {}) {
  return withFallback(async () => {
    const prompt = `Zet deze geplakte lijst met bedrijven (bijvoorbeeld gekopieerd uit Google Maps) om naar gestructureerde leads. Sla regels over die geen bedrijf zijn (reclames, beoordelingen, routeknoppen).

Branche kies je uit: ${BRANCHES.map(b => b.id).join(', ')}.
webStatus kies je uit: geen (geen website genoemd), facebook (alleen Facebook/Instagram), onbekend (wel een website, nog niet beoordeeld).

Geef een JSON-array: [{"naam": "", "branche": "", "plaats": "", "adres": "", "telefoon": "", "website": "", "webStatus": ""}]. Laat onbekende velden leeg. Verzin niets.

LIJST:
${String(text).slice(0, 12000)}`;
    const arr = await AI.json(prompt, { signal: opts.signal, tier: 'quick' });
    if (!Array.isArray(arr)) throw { code: 'invalid_json' };
    return { items: arr.filter(x => x && x.naam).slice(0, 60) };
  }, () => ({ items: parseLeadLines(text) }), opts);
}

/* ================================================================== */
/* Taken uitvoeren door de cofounder                                   */
/* ================================================================== */
async function executeTask(id, opts = {}) {
  const t = Store.get('tasks', id);
  if (!t || t.eigenaar !== 'ai' || t.status === 'klaar') return false;
  if (busy['task:' + id]) return false;
  setBusy('task:' + id, true);
  Store.edit('tasks', id, x => { x.status = 'bezig'; });
  try {
    let output = '';
    let ok = true;
    const l = leadById(t.leadId);
    if (t.type === 'pitch') {
      if (!l) { ok = false; output = 'De lead bestaat niet meer.'; }
      else { await runPitch(l.id, opts); output = `Pitch klaar voor ${l.naam}: bezoek-script, DM en e-mail staan bij de lead.`; }
    } else if (t.type === 'demo') {
      if (!l) { ok = false; output = 'De lead bestaat niet meer.'; }
      else if (l.siteId && Store.get('sites', l.siteId)) { output = `${l.naam} heeft al een demo in de Studio.`; }
      else { prepareCodeSite(siteInputFromLead(l), l.id); output = `Opdracht voor Claude Code staat klaar in de Studio. Klik daar op "Start in Claude Code" om de demo voor ${l.naam} te laten bouwen.`; }
    } else if (t.type === 'post') {
      const items = await runPosts(3, opts);
      output = `${items.length} posts klaar in Content: ${items.map(i => i.thema).join(', ')}.`;
    } else if (t.type === 'advies') {
      const r = await genAdvies(t.detail && t.detail.length > 10 ? t.detail : '', opts);
      output = r.tekst;
      logAct('ceo', 'Strategisch advies geschreven');
    } else {
      ok = false; output = 'Dit type taak kan ik niet zelf uitvoeren.';
    }
    Store.edit('tasks', id, x => { x.status = ok ? 'klaar' : 'open'; x.output = clip(output, 4000); x.klaarOp = ok ? Date.now() : null; });
    return ok;
  } catch (e) {
    Store.edit('tasks', id, x => { x.status = 'open'; });
    if (e && e.code === 'cancelled') throw e;
    toast(aiErrMsg(e), 'err');
    return false;
  } finally {
    setBusy('task:' + id, false);
  }
}

/* ================================================================== */
/* De werkdag: plannen en uitvoeren (het hart van de cofounder)         */
/* ================================================================== */
const run = { running: false, steps: [], ctl: null };
function step(tekst, status = 'ok') {
  run.steps.push({ t: Date.now(), tekst, status });
  scheduleRender();
  return run.steps.length - 1;
}
function stepDone(i, status = 'ok', tekst) {
  if (run.steps[i]) { run.steps[i].status = status; if (tekst) run.steps[i].tekst = tekst; }
  scheduleRender();
}

function rulePlan() {
  const p = P();
  const m = metrics();
  const taken = [];
  const actief = leads().filter(l => ACTIEF.includes(l.fase)).sort((a, b) => leadScore(b) - leadScore(a));
  const vandaag = today();
  for (const l of actief.filter(l => l.volgendeDatum && l.volgendeDatum <= vandaag).slice(0, 3)) {
    taken.push({ titel: `Opvolgen: ${l.naam}`, detail: l.volgendeActie || 'Neem contact op en spreek de volgende stap af.', eigenaar: 'jij', afdeling: 'sales', type: 'handmatig', leadId: l.id });
  }
  const demoLead = actief.find(l => !l.siteId && ['gevonden', 'benaderd', 'gesprek'].includes(l.fase));
  if (demoLead) taken.push({ titel: `Demo-site bouwen voor ${demoLead.naam}`, detail: 'Een voorbeeld om te laten zien bij het eerste gesprek.', eigenaar: 'ai', afdeling: 'studio', type: 'demo', leadId: demoLead.id });
  for (const l of actief.filter(l => !l.pitch && l.fase === 'gevonden').slice(0, 2)) {
    taken.push({ titel: `Pitch schrijven voor ${l.naam}`, detail: 'Bezoek-script, DM en e-mail.', eigenaar: 'ai', afdeling: 'sales', type: 'pitch', leadId: l.id });
  }
  const heeftOpen = kw => tasks().some(t => t.status !== 'klaar' && t.titel.toLowerCase().includes(kw));
  const rest = Math.max(0, num(p.weekdoel, 10) - m.dezeWeek);
  if (rest > 0 && !heeftOpen('aanspreken') && !heeftOpen('spreek')) taken.push({ titel: `Spreek deze week nog ${rest} bedrijven aan`, detail: 'Neem een demo mee op je telefoon. Zet elk gesprek daarna op "Aangesproken" in Leads.', eigenaar: 'jij', afdeling: 'sales', type: 'handmatig' });
  if (leads().filter(l => l.fase === 'gevonden').length < 10 && !heeftOpen('leadlijst')) taken.push({ titel: 'Leadlijst aanvullen via de Leadfinder', detail: 'Zoek in Google Maps naar bedrijven zonder (goede) website en zet er minstens 10 in Wavemarrow HQ.', eigenaar: 'jij', afdeling: 'sales', type: 'handmatig' });
  const recentPost = posts().some(x => x.aangemaakt > Date.now() - 7 * 864e5);
  if (!recentPost) taken.push({ titel: 'Content voor deze week schrijven', detail: 'Drie posts voor Instagram, LinkedIn en Google.', eigenaar: 'ai', afdeling: 'marketing', type: 'post' });
  const ms = nextMilestone();
  const msGedekt = ms && ms.kw && tasks().some(t => t.status !== 'klaar' && t.titel.toLowerCase().includes(ms.kw));
  if (ms && !ms.auto && !msGedekt) taken.push({ titel: ms.titel, detail: `Mijlpaal in de fase "${currentPhase().titel}" van het groeiplan.`, eigenaar: 'jij', afdeling: 'ceo', type: 'handmatig' });
  const focus = demoLead ? `Een demo klaarzetten voor ${demoLead.naam} en aanspreken` : rest > 0 ? 'Bedrijven aanspreken' : 'Leads opvolgen';
  const briefing = [
    `Deze week heb je ${m.dezeWeek} van de ${p.weekdoel} bedrijven aangesproken${rest > 0 ? `; er moeten er nog ${rest}` : ', het weekdoel is binnen'}.`,
    m.pijplijn ? `Er ${m.pijplijn === 1 ? 'loopt 1 lead' : `lopen ${m.pijplijn} leads`}${m.openOffertesN ? ` en ${m.openOffertesN} offertes (${eur(m.openOffertes)})` : ''}.` : 'Je pijplijn is nog leeg, dus vandaag draait om leads vinden.',
    demoLead ? `Ik bouw een demo voor ${demoLead.naam}, zodat je iets kunt laten zien.` : '',
    ms ? `Volgende mijlpaal: ${ms.titel}.` : ''
  ].filter(Boolean).join(' ');
  return { briefing, focus, taken: taken.slice(0, 7) };
}

async function aiPlan(signal) {
  const prompt = `Je bent de AI-cofounder van ${P().bedrijf}. Je runt samen met de eigenaar het bedrijf. Plan de werkdag van vandaag.

${companyContext()}

REGELS:
- Maximaal 6 taken. Taken voor jezelf ("ai") zijn alleen deze types: "pitch" (pitch schrijven, leadId verplicht), "demo" (demo-site bouwen, leadId verplicht), "post" (3 posts schrijven), "advies" (strategisch memo, zet de vraag in detail).
- Taken voor de eigenaar ("jij") zijn type "handmatig": dingen die een mens moet doen, zoals langsgaan, bellen, opvolgen, iets regelen.
- Geef geen taken die al als open taak bestaan. Bouw geen demo of pitch voor een lead die er al een heeft.
- Leg de nadruk op wat het bedrijf vandaag dichter bij betalende klanten brengt.
- leadId moet exact een id uit de LEADS-lijst zijn, of null.
- briefing: 2 tot 4 zinnen, persoonlijk gericht aan de eigenaar, met de belangrijkste cijfers. focus: maximaal 8 woorden.
${STYLE_RULES}

Geef precies dit JSON-object terug:
{"briefing": "", "focus": "", "taken": [{"titel": "", "detail": "", "eigenaar": "ai" | "jij", "afdeling": "ceo" | "sales" | "studio" | "marketing" | "financien" | "ops", "type": "pitch" | "demo" | "post" | "advies" | "handmatig", "leadId": null}]}`;
  const j = await AI.json(prompt, { signal });
  if (!j || typeof j !== 'object' || !Array.isArray(j.taken)) throw { code: 'invalid_json' };
  const taken = [];
  for (const t of j.taken.slice(0, 8)) {
    if (!t || !t.titel) continue;
    const eigenaar = t.eigenaar === 'ai' ? 'ai' : 'jij';
    const leadId = t.leadId && leadById(t.leadId) ? t.leadId : null;
    let type = eigenaar === 'ai' ? (AI_TYPES.includes(t.type) ? t.type : null) : 'handmatig';
    if (eigenaar === 'ai' && (type === 'pitch' || type === 'demo') && !leadId) type = null;
    if (!type) continue;
    if (type === 'pitch' && leadById(leadId).pitch) continue;
    if (type === 'demo' && leadById(leadId).siteId) continue;
    taken.push({ titel: clip(t.titel, 140), detail: clip(t.detail, 600), eigenaar, afdeling: AFDELINGEN[t.afdeling] ? t.afdeling : 'ops', type, leadId });
  }
  return { briefing: clip(j.briefing || '', 900), focus: clip(j.focus || '', 80), taken: taken.slice(0, 6) };
}

async function startWerkdag() {
  if (run.running) return;
  if (Store.readOnly) { toast('Je kunt hier alleen meekijken.', 'err'); return; }
  run.running = true;
  run.steps = [];
  run.ctl = new AbortController();
  const signal = run.ctl.signal;
  const p = P();
  try {
    const m = metrics();
    if (SiteSync.mcp) {
      const i = step('Nieuwe aanvragen van wavemarrow.nl ophalen…', 'busy');
      const r = await fetchSiteAanvragen({ auto: true });
      stepDone(i, r.fout ? 'warn' : 'ok', r.fout ? 'Aanvragen ophalen lukte niet: ' + r.fout : [r.n ? `${r.n} nieuwe aanvra${r.n === 1 ? 'ag' : 'gen'} van de website binnengehaald, met een taak voor jou.` : 'Geen nieuwe aanvragen op de website.', r.akkoorden ? `${r.akkoorden} offerte${r.akkoorden === 1 ? '' : 's'} online geaccepteerd!` : ''].filter(Boolean).join(' '));
    }
    step(`Stand gelezen: ${m.totaalLeads} leads, ${m.dezeWeek}/${p.weekdoel} aangesproken deze week, ${tasks().filter(t => t.status !== 'klaar').length} open taken.`);
    let plan;
    let bron = 'regels';
    if (AI.ok()) {
      const i = step('Ik maak de planning voor vandaag…', 'busy');
      try {
        plan = await aiPlan(signal);
        bron = 'ai';
        stepDone(i, 'ok', 'Planning gemaakt.');
      } catch (e) {
        if (e && e.code === 'cancelled') throw e;
        stepDone(i, 'warn', aiErrMsg(e) + ' Ik plan met vaste regels.');
        plan = rulePlan();
      }
    } else {
      plan = rulePlan();
      step('Planning gemaakt met vaste regels (geen AI verbonden).');
    }
    Store.put('meta', { id: 'briefing', datum: today(), tekst: plan.briefing, focus: plan.focus, bron, t: Date.now() });
    let nAi = 0, nJij = 0;
    for (const t of plan.taken) {
      const task = newTask({ ...t, bron: 'werkdag' });
      if (isDuplicateTask(task)) continue;
      Store.put('tasks', task);
      if (task.eigenaar === 'ai') nAi++; else nJij++;
    }
    step(`${nAi + nJij} nieuwe taken ingepland: ${nAi} voor mij, ${nJij} voor jou.`);
    logAct('ceo', `Werkdag gestart${plan.focus ? ': ' + plan.focus : ''}`);
    const open = tasks().filter(t => t.eigenaar === 'ai' && t.status === 'open').sort((a, b) => a.aangemaakt - b.aangemaakt).slice(0, 4);
    if (p.autonomie === 'uitvoeren') {
      for (const t of open) {
        if (signal.aborted) throw { code: 'cancelled' };
        const label = { pitch: 'Pitch schrijven', demo: 'Demo-opdracht voor Claude Code', post: 'Content schrijven', advies: 'Advies schrijven' }[t.type] || 'Taak uitvoeren';
        const i = step(`${label}: ${t.titel}…`, 'busy');
        const ok = await executeTask(t.id, { signal, onFallbackMsg: false });
        const after = Store.get('tasks', t.id);
        stepDone(i, ok ? 'ok' : 'warn', ok ? `${t.titel}: klaar.${after && after.output && t.type !== 'advies' ? ' ' + clip(after.output, 140) : ''}` : `${t.titel}: niet gelukt, staat nog open.`);
      }
    } else if (open.length) {
      step(`Autonomie staat op "voorstellen": ${open.length} taken wachten op je akkoord.`, 'warn');
    }
    const jijOpen = tasks().filter(t => t.eigenaar === 'jij' && t.status !== 'klaar').length;
    step(`Klaar. Er staan ${jijOpen} taken voor je klaar.`);
  } catch (e) {
    if (e && e.code === 'cancelled') step('Gestopt op jouw verzoek.', 'warn');
    else { step('Er ging iets mis: ' + aiErrMsg(e), 'warn'); console.error(e); }
  } finally {
    run.running = false;
    run.ctl = null;
    scheduleRender();
  }
}

/* ================================================================== */
/* Chat met de cofounder                                               */
/* ================================================================== */
const chat = { streaming: false, text: '', ctl: null, draft: '' };
function chatMessages() { const d = Store.get('meta', 'chat'); return d && Array.isArray(d.messages) ? d.messages : []; }
function saveChat(messages) { Store.put('meta', { id: 'chat', messages: messages.slice(-40) }); }

const CHAT_RULES = () => `Je bent de AI-cofounder van ${P().bedrijf}, een jong webdesignbedrijf voor lokale ondernemers. Je praat met de eigenaar, ${P().eigenaar}. Je bent een nuchtere, slimme zakenpartner: kort, concreet, eerlijk, en je denkt mee over omzet, klanten en groei. ${STYLE_RULES}

Je kunt dingen in het systeem doen. Wil je iets doen, eindig dan je antwoord met een regel die precies "ACTIES:" is, gevolgd door een JSON-array op de volgende regel. Mogelijke acties:
{"type": "nieuwe_lead", "naam": "", "branche": "${BRANCHES.map(b => b.id).join('|')}", "plaats": "", "webStatus": "geen|facebook|slecht|ok|onbekend", "notities": ""}
{"type": "nieuwe_taak", "titel": "", "detail": "", "eigenaar": "jij|ai", "taakType": "handmatig|pitch|demo|post|advies", "afdeling": "ceo|sales|studio|marketing|financien|ops", "leadNaam": ""}
{"type": "lead_fase", "leadNaam": "", "fase": "${FASES.map(f => f.id).join('|')}"}
{"type": "lead_notitie", "leadNaam": "", "tekst": ""}
Doe alleen acties waar de eigenaar om vraagt of die duidelijk volgen uit wat hij zegt. Zonder acties laat je de ACTIES-regel weg. Gebruik geen markdown-kopjes.

ACTUELE STAND VAN HET BEDRIJF:
${companyContext()}`;

function splitActions(text) {
  const idx = text.search(/\n?\s*ACTIES:\s*/);
  if (idx < 0) return { antwoord: text.trim(), acties: [] };
  const antwoord = text.slice(0, idx).trim();
  let acties = [];
  try { const j = parseJsonLoose(text.slice(idx).replace(/^\s*ACTIES:\s*/, '')); acties = Array.isArray(j) ? j : (j && typeof j === 'object' ? [j] : []); } catch { acties = []; }
  return { antwoord, acties };
}
function applyChatActions(acties) {
  const done = [];
  for (const a of acties.slice(0, 10)) {
    if (!a || typeof a !== 'object') continue;
    if (a.type === 'nieuwe_lead' && a.naam) {
      if (leadByName(a.naam)) { done.push(`Lead ${a.naam} bestond al`); continue; }
      const l = newLead({ ...a, bron: 'via cofounder-chat' });
      Store.put('leads', l);
      logAct('sales', `Lead toegevoegd: ${l.naam}`);
      done.push(`Lead toegevoegd: ${l.naam}`);
    } else if (a.type === 'nieuwe_taak' && a.titel) {
      const l = a.leadNaam ? leadByName(a.leadNaam) : null;
      const t = newTask({ titel: a.titel, detail: a.detail, eigenaar: a.eigenaar, type: a.taakType, afdeling: a.afdeling, leadId: l ? l.id : null, bron: 'chat' });
      if ((t.type === 'pitch' || t.type === 'demo') && !t.leadId) { t.eigenaar = 'jij'; t.type = 'handmatig'; }
      if (isDuplicateTask(t)) { done.push(`Taak bestond al: ${t.titel}`); continue; }
      Store.put('tasks', t);
      done.push(`Taak gepland (${t.eigenaar === 'ai' ? 'cofounder' : 'jij'}): ${t.titel}`);
    } else if (a.type === 'lead_fase' && a.leadNaam && FASE_NAAM[a.fase]) {
      const l = leadByName(a.leadNaam);
      if (!l) { done.push(`Lead niet gevonden: ${a.leadNaam}`); continue; }
      setFase(l.id, a.fase, 'ai');
      done.push(`${l.naam} → ${FASE_NAAM[a.fase]}`);
    } else if (a.type === 'lead_notitie' && a.leadNaam && a.tekst) {
      const l = leadByName(a.leadNaam);
      if (!l) { done.push(`Lead niet gevonden: ${a.leadNaam}`); continue; }
      addLeadNote(l.id, a.tekst);
      done.push(`Notitie bij ${l.naam}`);
    }
  }
  return done;
}
async function sendChat(text) {
  text = String(text || '').trim();
  if (!text || chat.streaming) return;
  if (!AI.ok()) { toast('Verbind eerst Claude om te chatten.', 'err'); return; }
  const history = chatMessages();
  const mine = { rol: 'jij', tekst: clip(text, 4000), t: Date.now() };
  saveChat([...history, mine]);
  chat.draft = '';
  chat.streaming = true;
  chat.text = '';
  chat.ctl = new AbortController();
  scheduleRender();
  const turns = [{ role: 'user', content: CHAT_RULES() }];
  for (const m of history.slice(-12)) turns.push({ role: m.rol === 'jij' ? 'user' : 'assistant', content: m.tekst || '…' });
  turns.push({ role: 'user', content: text });
  try {
    const full = await AI.text(turns, {
      signal: chat.ctl.signal,
      onText: ({ text: t }) => { chat.text = splitActions(t).antwoord || t.replace(/\n?\s*ACTIES:[\s\S]*$/, ''); updateStreamBubble(); }
    });
    const { antwoord, acties } = splitActions(full);
    const done = applyChatActions(acties);
    saveChat([...chatMessages(), { rol: 'cofounder', tekst: clip(antwoord || 'Gedaan.', 6000), acties: done, t: Date.now() }]);
  } catch (e) {
    const partial = e && e.text ? splitActions(e.text).antwoord : '';
    saveChat([...chatMessages(), { rol: 'cofounder', tekst: (partial ? partial + '\n\n' : '') + '(' + aiErrMsg(e) + ')', acties: [], t: Date.now(), fout: true }]);
  } finally {
    chat.streaming = false;
    chat.text = '';
    chat.ctl = null;
    scheduleRender();
  }
}
function updateStreamBubble() {
  const el = $('#streamBubble');
  if (el) { el.textContent = chat.text || 'Aan het nadenken…'; const log = $('#chatLog'); if (log) log.scrollTop = log.scrollHeight; }
}
