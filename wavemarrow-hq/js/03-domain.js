/* ================================================================== */
/* Bedrijfslogica                                                      */
/* ================================================================== */
const leads = () => Store.list('leads');
const tasks = () => Store.list('tasks');
const quotes = () => Store.list('quotes');
const sites = () => Store.list('sites');
const posts = () => Store.list('posts');
const leadById = id => (id ? Store.get('leads', id) : null);
const leadByName = name => leads().find(l => sameName(l.naam, name));

function leadScore(l) {
  let s = { geen: 45, facebook: 40, slecht: 35, onbekend: 20, ok: 5 }[l.webStatus] ?? 20;
  if (l.branche && l.branche !== 'overig') s += 15;
  if (l.telefoon || l.email || l.instagram) s += 10;
  if (/netwerk|kenni|familie|vriend|klant van|doorverwez/i.test(l.bron || '')) s += 20;
  if (/^Website-aanvraag/.test(l.bron || '')) s += 40;
  if (l.siteId) s += 10;
  return Math.max(0, Math.min(100, s));
}
const scoreClass = s => (s >= 65 ? 'hi' : s >= 40 ? 'mid' : 'lo');

function newLead(fields) {
  const now = Date.now();
  const l = {
    id: uid('l'),
    naam: clip(fields.naam, 80) || 'Naamloos bedrijf',
    branche: BRANCHE_NAAM[fields.branche] ? fields.branche : guessBranche(fields.branche || fields.naam),
    plaats: clip(fields.plaats, 60),
    adres: clip(fields.adres, 120),
    telefoon: clip(fields.telefoon, 40),
    email: clip(fields.email, 80),
    instagram: clip(fields.instagram, 80),
    website: clip(fields.website, 160),
    boekingslink: clip(fields.boekingslink, 200),
    webStatus: WEBSTATUS[fields.webStatus] ? fields.webStatus : 'onbekend',
    contact: CONTACT[fields.contact] ? fields.contact : 'onbekend',
    fase: FASE_NAAM[fields.fase] ? fields.fase : 'gevonden',
    bron: clip(fields.bron, 80),
    notities: clip(fields.notities, 2000),
    volgendeActie: clip(fields.volgendeActie, 200),
    volgendeDatum: isDate(fields.volgendeDatum) ? fields.volgendeDatum : '',
    waarde: num(fields.waarde, 0),
    aangemaakt: now,
    bijgewerkt: now,
    history: [{ t: now, tekst: 'Toegevoegd' + (fields.bron ? ' (bron: ' + clip(fields.bron, 60) + ')' : '') }]
  };
  if (l.fase !== 'gevonden') l.benaderdOp = today();
  if (l.fase === 'klant') l.klantOp = today();
  return l;
}

function guessBranche(text) {
  const t = String(text || '').toLowerCase();
  if (/kap|barb|hair|haar/.test(t)) return 'kapper';
  if (/nagel|nail|beaut|schoonheid|salon|lash|brow/.test(t)) return 'beauty';
  if (/schilder|paint/.test(t)) return 'schilder';
  if (/klus|bouw|aannem|timmer|loodgiet|install|dak/.test(t)) return 'klus';
  if (/caf|restaur|lunch|bistro|bar\b|eetcaf|koffie|bakker|snack/.test(t)) return 'horeca';
  if (/garage|auto|apk|band/.test(t)) return 'garage';
  return 'overig';
}

/* Fase wijzigen met historie en tijdstempels voor de weekteller */
function applyFase(l, fase) {
  if (!FASE_NAAM[fase] || l.fase === fase) return false;
  l.history = Array.isArray(l.history) ? l.history : [];
  l.history.push({ t: Date.now(), tekst: `Fase: ${FASE_NAAM[l.fase] || l.fase} → ${FASE_NAAM[fase]}` });
  if (l.history.length > 60) l.history = l.history.slice(-60);
  l.fase = fase;
  if (fase !== 'gevonden' && !l.benaderdOp) l.benaderdOp = today();
  if (fase === 'klant' && !l.klantOp) l.klantOp = today();
  l.bijgewerkt = Date.now();
  return true;
}
function setFase(id, fase, wie = 'jij') {
  const l = leadById(id);
  if (!l || l.fase === fase) return;
  const naam = l.naam;
  Store.edit('leads', id, x => applyFase(x, fase));
  logAct('sales', `${naam} → ${FASE_NAAM[fase]}`, wie);
}
function addLeadNote(id, tekst) {
  Store.edit('leads', id, l => {
    l.history = Array.isArray(l.history) ? l.history : [];
    l.history.push({ t: Date.now(), tekst: clip(tekst, 300) });
    if (l.history.length > 60) l.history = l.history.slice(-60);
    l.bijgewerkt = Date.now();
  });
}

/* Taken */
function newTask(f) {
  return {
    id: uid('t'),
    titel: clip(f.titel, 140) || 'Taak',
    detail: clip(f.detail, 600),
    eigenaar: f.eigenaar === 'ai' ? 'ai' : 'jij',
    afdeling: AFDELINGEN[f.afdeling] ? f.afdeling : 'ops',
    type: f.eigenaar === 'ai' && AI_TYPES.includes(f.type) ? f.type : 'handmatig',
    leadId: f.leadId && leadById(f.leadId) ? f.leadId : null,
    status: 'open',
    due: isDate(f.due) ? f.due : '',
    bron: f.bron || 'handmatig',
    aangemaakt: Date.now()
  };
}
function isDuplicateTask(t) {
  return tasks().some(x => x.status !== 'klaar' && (
    sameName(x.titel, t.titel) ||
    (t.eigenaar === 'ai' && x.eigenaar === 'ai' && x.type === t.type && x.leadId && x.leadId === t.leadId)
  ));
}
function completeTask(id, done = true) {
  const t = Store.get('tasks', id);
  if (!t) return;
  Store.edit('tasks', id, x => { x.status = done ? 'klaar' : 'open'; x.klaarOp = done ? Date.now() : null; });
  if (done && t.eigenaar === 'jij') logAct(t.afdeling, 'Afgerond: ' + t.titel, 'jij');
}

/* Activiteitenlog: één document per dag */
function logAct(afdeling, tekst, wie = 'ai') {
  const id = today();
  const cur = Store.get('log', id) || { id, entries: [] };
  const entries = Array.isArray(cur.entries) ? cur.entries.slice(-149) : [];
  entries.push({ t: Date.now(), wie, afdeling: AFDELINGEN[afdeling] ? afdeling : 'ops', tekst: clip(tekst, 240) });
  Store.put('log', { id, entries });
}
function recentLog(n = 30) {
  return Store.list('log').flatMap(d => Array.isArray(d.entries) ? d.entries : []).sort((a, b) => b.t - a.t).slice(0, n);
}
function pruneLog() {
  const cutoff = addDays(today(), -60);
  for (const d of Store.list('log')) if (isDate(d.id) && d.id < cutoff) Store.del('log', d.id);
}

/* Cijfers */
function quoteTotal(q) { return (q.regels || []).reduce((s, r) => s + num(r.bedrag), 0); }
function metrics() {
  const L = leads();
  const ws = weekStart();
  const mk = monthKey();
  const Q = quotes();
  const akkoord = Q.filter(q => q.status === 'akkoord');
  return {
    pijplijn: L.filter(l => ACTIEF.includes(l.fase)).length,
    totaalLeads: L.length,
    klanten: L.filter(l => l.fase === 'klant').length,
    dezeWeek: L.filter(l => l.benaderdOp && l.benaderdOp >= ws).length,
    openOffertes: Q.filter(q => q.status === 'concept' || q.status === 'verstuurd').reduce((s, q) => s + quoteTotal(q), 0),
    openOffertesN: Q.filter(q => q.status === 'concept' || q.status === 'verstuurd').length,
    getekendMaand: akkoord.filter(q => monthKey(q.akkoordOp || '') === mk).reduce((s, q) => s + quoteTotal(q), 0),
    getekendTotaal: akkoord.reduce((s, q) => s + quoteTotal(q), 0),
    mrr: akkoord.reduce((s, q) => s + num(q.onderhoud), 0),
    abonnementen: akkoord.filter(q => num(q.onderhoud) > 0).length,
    klantenMaand: L.filter(l => l.klantOp && monthKey(l.klantOp) === mk).length
  };
}
function weeksReachedStreak() {
  const doel = Math.max(1, num(P().weekdoel, 10));
  const counts = {};
  for (const l of leads()) if (l.benaderdOp) { const w = weekStart(l.benaderdOp); counts[w] = (counts[w] || 0) + 1; }
  let streak = 0, best = 0;
  let w = weekStart();
  if ((counts[w] || 0) < doel) w = addDays(w, -7); // lopende week telt pas mee als hij gehaald is
  for (let i = 0; i < 104; i++) {
    if ((counts[w] || 0) >= doel) { streak++; best = Math.max(best, streak); } else break;
    w = addDays(w, -7);
  }
  return best;
}
function autoDone(key) {
  const m = metrics();
  switch (key) {
    case 'demo1': return sites().length >= 1;
    case 'leads30': return m.totaalLeads >= 30;
    case 'klant1': return m.klanten >= 1;
    case 'klant3': return m.klanten >= 3;
    case 'streak4': return weeksReachedStreak() >= 4;
    case 'maand4': {
      const per = {};
      for (const l of leads()) if (l.klantOp) per[monthKey(l.klantOp)] = (per[monthKey(l.klantOp)] || 0) + 1;
      return Object.values(per).some(n => n >= 4);
    }
    case 'mrr5': return m.abonnementen >= 5;
    case 'mrr20': return m.abonnementen >= 20;
    case 'omzet10k': return m.getekendTotaal >= 10000;
    default: return false;
  }
}
function planState() { return Store.get('meta', 'plan') || { id: 'plan', done: {} }; }
function msDone(ms) { return ms.auto ? autoDone(ms.auto) : !!(planState().done || {})[ms.id]; }
function currentPhase() {
  for (const f of PLAN) if (f.mijlpalen.some(ms => !msDone(ms))) return f;
  return PLAN[PLAN.length - 1];
}
function nextMilestone() {
  const f = currentPhase();
  return f.mijlpalen.find(ms => !msDone(ms)) || null;
}

/* ================================================================== */
/* Startpakket: wat er al in het plan stond                            */
/* ================================================================== */
function starterData() {
  const now = Date.now();
  const vertigo = {
    id: 'l-vertigo',
    naam: 'Kapper Vertigo',
    branche: 'kapper',
    plaats: '', adres: '', telefoon: '', email: '', instagram: '', website: '', boekingslink: '',
    webStatus: 'onbekend',
    fase: 'gevonden',
    bron: 'Eigen netwerk (je eigen kapper)',
    notities: 'Beste eerste kans. Bouw vooraf een demo met hun bestaande boekingssysteem erin en laat die op je telefoon zien bij je volgende knipbeurt.',
    volgendeActie: 'Demo laten zien bij de volgende knipbeurt',
    volgendeDatum: '',
    waarde: 995,
    aangemaakt: now, bijgewerkt: now,
    history: [{ t: now, tekst: 'Toegevoegd vanuit je plan' }]
  };
  const mk = (titel, detail, afdeling, extra = {}) => ({
    id: uid('t'), titel, detail, eigenaar: 'jij', afdeling, type: 'handmatig', leadId: null,
    status: 'open', due: '', bron: 'startpakket', aangemaakt: now, ...extra
  });
  const taken = [
    mk('Wavemarrow opzoeken in het KVK-register', 'Kijk of de naam in Nederland al in gebruik is en schrijf je bedrijf in onder Wavemarrow.', 'ops'),
    mk('Visitekaartje kiezen en bestellen', 'Kies stijl A, B of C op het canvas en vul achternaam en 06-nummer in; domein en e-mail staan er al op. Geen plaatsnaam, zodat ze na een verhuizing blijven kloppen.', 'marketing'),
    mk('Leadlijst maken via Google Maps', 'Gebruik de Leadfinder bij Leads. Deel in: geen website, slechte website, alleen Facebook. De eerste twee zijn je doelgroep.', 'sales'),
    mk('Elke week 10 bedrijven aanspreken', 'Nee is normaal. Met 1 op de 10 ja zit je op één site per week.', 'sales'),
    { ...mk('Demo-site bouwen voor Kapper Vertigo', 'Een voorbeeldsite om op je telefoon te laten zien, met een knop naar hun bestaande boekingssysteem.', 'studio'), eigenaar: 'ai', type: 'demo', leadId: 'l-vertigo' }
  ];
  const profile = { ...clone(DEFAULT_PROFILE) };
  const plan = { id: 'plan', done: { domein: true } };
  const log = { id: today(), entries: [{ t: now, wie: 'ai', afdeling: 'ceo', tekst: 'Wavemarrow HQ opgezet met het plan uit je document: Kapper Vertigo als eerste kans, 10 bedrijven per week als ritme.' }] };
  return { leads: [vertigo], tasks: taken, meta: [profile, plan], log: [log] };
}
function installStarter() {
  const s = starterData();
  for (const c of Object.keys(s)) for (const o of s[c]) Store.put(c, o);
  toast('Wavemarrow HQ staat klaar.');
}

/* ================================================================== */
/* Context voor de AI                                                  */
/* ================================================================== */
function companyContext() {
  const p = P();
  const m = metrics();
  const fase = currentPhase();
  const lines = [];
  lines.push(`BEDRIJF: ${p.bedrijf} (eenmanszaak in opbouw, Nederland). Eigenaar: ${p.eigenaar}. Slogan: "${p.slogan}".`);
  lines.push(`PROPOSITIE: ${p.propositie}`);
  lines.push(`DOELGROEP: ${p.doelgroep}`);
  if (p.werkgebied) lines.push(`WERKGEBIED: ${p.werkgebied}`);
  lines.push(`PAKKETTEN: ${p.pakketten.map(k => `${k.naam} ${eur(k.prijs)} (${k.omschrijving})`).join(' | ')}. Onderhoud ${eur(p.onderhoud)} per maand.`);
  lines.push(`DOELEN: ${p.weekdoel} bedrijven aanspreken per week, ${p.doelPerMaand} sites per maand, verwachte conversie ${p.conversie}%.`);
  lines.push(`STAND: ${m.totaalLeads} leads, ${m.pijplijn} actief, ${m.klanten} klanten, deze week ${m.dezeWeek}/${p.weekdoel} aangesproken, open offertes ${eur(m.openOffertes)}, getekend deze maand ${eur(m.getekendMaand)}, onderhoud ${eur(m.mrr)} per maand.`);
  lines.push(`GROEIPLAN: huidige fase "${fase.titel}" (${fase.doel}). Open mijlpalen: ${fase.mijlpalen.filter(x => !msDone(x)).map(x => x.titel).join('; ') || 'geen'}.`);
  const L = leads().filter(l => l.fase !== 'afgewezen').sort((a, b) => leadScore(b) - leadScore(a)).slice(0, 18);
  if (L.length) {
    lines.push('LEADS (id | naam | branche | plaats | fase | website | aanpak | pitch | demo | volgende actie):');
    for (const l of L) lines.push(`- ${l.id} | ${l.naam} | ${BRANCHE_NAAM[l.branche] || l.branche} | ${l.plaats || '?'} | ${FASE_NAAM[l.fase]} | ${WEBSTATUS[l.webStatus]} | ${CONTACT[l.contact] || CONTACT.onbekend} | ${l.pitch ? 'ja' : 'nee'} | ${l.siteId ? 'ja' : 'nee'} | ${l.volgendeActie || '-'}${l.volgendeDatum ? ' op ' + l.volgendeDatum : ''}`);
  } else lines.push('LEADS: nog geen.');
  const open = tasks().filter(t => t.status !== 'klaar').slice(0, 15);
  lines.push('OPEN TAKEN: ' + (open.length ? open.map(t => `[${t.eigenaar === 'ai' ? 'AI' : 'jij'}] ${t.titel}`).join('; ') : 'geen'));
  const lastPost = posts().sort((a, b) => b.aangemaakt - a.aangemaakt)[0];
  lines.push('LAATSTE CONTENT: ' + (lastPost ? `${KANALEN[lastPost.kanaal] || lastPost.kanaal} op ${new Date(lastPost.aangemaakt).toLocaleDateString('nl-NL')}` : 'nog niets'));
  lines.push(`VANDAAG: ${new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`);
  return lines.join('\n');
}
const STYLE_RULES = 'Schrijf in helder, natuurlijk Nederlands, je-vorm, zonder overdreven verkooppraat, zonder emoji tenzij gevraagd. Verzin geen feiten (geen reviews, jaartallen, prijzen van de klant, prijzen of awards); gebruik [vierkante haken] voor wat nog ingevuld moet worden.';

function leadBrief(l) {
  return [
    `Naam: ${l.naam}`,
    `Branche: ${BRANCHE_NAAM[l.branche] || l.branche}`,
    l.plaats && `Plaats: ${l.plaats}`,
    `Huidige online situatie: ${WEBSTATUS[l.webStatus]}${l.website ? ' (' + l.website + ')' : ''}`,
    l.instagram && `Instagram/Facebook: ${l.instagram}`,
    CONTACT[l.contact] && l.contact !== 'onbekend' && `Aanpak: ${CONTACT_UITLEG[l.contact]}`,
    l.boekingslink && `Bestaand boekingssysteem: ${l.boekingslink}`,
    l.bron && `Hoe we ze kennen: ${l.bron}`,
    l.notities && `Notities: ${l.notities}`
  ].filter(Boolean).join('\n');
}

/* ================================================================== */
/* Sjablonen (werken zonder AI)                                        */
/* ================================================================== */
function situatieZin(l) {
  switch (l.webStatus) {
    case 'geen': return `${l.naam} nog geen eigen website heeft`;
    case 'facebook': return `${l.naam} online vooral via social media te vinden is, maar nog geen eigen website heeft`;
    case 'slecht': return `de website van ${l.naam} wel wat opfrissing kan gebruiken, vooral op de telefoon`;
    case 'ok': return `${l.naam} al een website heeft, maar ik zie nog kansen om meer klanten te laten boeken`;
    default: return `${l.naam} online nog meer klanten kan trekken`;
  }
}
function pitchTemplate(l) {
  const p = P();
  const ik = p.eigenaar + (p.achternaam ? ' ' + p.achternaam : '');
  const contact = [p.telefoon, p.email, p.domein].filter(Boolean).join(' · ') || '[06-nummer] · [e-mail]';
  const demo = leadHeeftDemo(l) ? 'Ik heb alvast een voorbeeld gemaakt van hoe jullie site eruit kan zien.' : 'Ik maak graag vrijblijvend een voorbeeld van hoe jullie site eruit kan zien.';
  return {
    bezoek: `Hoi! Ik ben ${p.eigenaar}, ik maak websites voor ondernemers hier in de buurt onder de naam ${p.bedrijf}.\n\nIk zag dat ${situatieZin(l)}. ${demo} Mag ik het je even laten zien? Het duurt twee minuten.\n\n(Laat de demo zien op je telefoon.)\n\nAls je het wat vindt, zet ik hem binnen een week live. Daarna regel ik ook de updates, dus je hebt er geen omkijken naar. Zal ik je kaartje achterlaten, dan kun je er rustig over nadenken?`,
    dm: `Hoi ${l.naam}! Ik ben ${p.eigenaar} van ${p.bedrijf}, ik maak websites voor lokale ondernemers. Ik zag dat ${situatieZin(l)}. ${demo} Zal ik je de link sturen? Geheel vrijblijvend.`,
    onderwerp: `Een website voor ${l.naam}`,
    email: `Hoi,\n\nIk ben ${ik} van ${p.bedrijf}. Ik bouw websites voor ondernemers${p.werkgebied ? ' in ' + p.werkgebied : ' in de buurt'}.\n\nIk zag dat ${situatieZin(l)}. Een eigen site zorgt ervoor dat mensen die op Google zoeken jullie vinden, en meteen kunnen bellen, appen of boeken.\n\n${demo} Hebben jullie deze week tien minuten om ernaar te kijken? Ik kom ook graag even langs.\n\nGroet,\n${ik}\n${p.bedrijf} · ${contact}`
  };
}

const BRANCHE_CONTENT = {
  kapper: { kop: 'Knippen, kleuren en stylen', sub: 'Loop binnen of boek je afspraak online.', diensten: [['Knippen', 'Dames, heren en kinderen. Een coupe die bij je past.'], ['Kleuren', 'Van subtiele highlights tot een complete kleurverandering.'], ['Baard & styling', 'Strak bijgewerkt, klaar voor het weekend.']], cta: 'Afspraak maken', accent: '#B4532A' },
  beauty: { kop: 'Tijd voor jezelf', sub: 'Nagels, wimpers en verzorging met aandacht.', diensten: [['Nagels', 'Gellak, acryl en nail art.'], ['Wimpers & brows', 'Lifting, extensions en verven.'], ['Verzorging', 'Gezichtsbehandelingen om even bij te komen.']], cta: 'Boek een behandeling', accent: '#B03A6F' },
  schilder: { kop: 'Strak schilderwerk, binnen en buiten', sub: 'Vakwerk voor particulieren en bedrijven.', diensten: [['Buitenschilderwerk', 'Kozijnen, deuren en gevels die jaren mooi blijven.'], ['Binnenschilderwerk', 'Muren, plafonds en trappen, netjes afgewerkt.'], ['Advies', 'Hulp bij kleurkeuze en onderhoudsplanning.']], cta: 'Vraag een offerte aan', accent: '#2F6B4F' },
  klus: { kop: 'Eén vakman voor al je klussen', sub: 'Verbouwen, repareren of afwerken: wij regelen het.', diensten: [['Verbouwen', 'Badkamers, keukens en uitbouwen.'], ['Reparaties', 'Van lekkage tot klemmende deur.'], ['Afwerking', 'Vloeren, wanden en plafonds.']], cta: 'Vraag een offerte aan', accent: '#C27A12' },
  horeca: { kop: 'Welkom aan tafel', sub: 'Lekker eten en drinken in een fijne sfeer.', diensten: [['Ontbijt & lunch', 'Vers bereid, elke dag.'], ['Borrel & diner', 'Schuif aan voor een hapje en een drankje.'], ['Groepen', 'Reserveer voor verjaardagen en uitjes.']], cta: 'Reserveer een tafel', accent: '#9C3D2E' },
  garage: { kop: 'Je auto in goede handen', sub: 'Onderhoud, APK en reparaties zonder verrassingen.', diensten: [['APK', 'Snel gekeurd, eerlijk advies.'], ['Onderhoud', 'Kleine en grote beurten voor alle merken.'], ['Reparatie', 'Storingen opgespoord en verholpen.']], cta: 'Plan een afspraak', accent: '#1F5FA8' },
  overig: { kop: 'Vakmanschap om de hoek', sub: 'Persoonlijk, betrouwbaar en dichtbij.', diensten: [['Onze diensten', 'Wat wij voor je kunnen doen.'], ['Werkwijze', 'Helder en zonder verrassingen.'], ['Contact', 'Even overleggen? Neem contact op.']], cta: 'Neem contact op', accent: '#2340E8' }
};

const SITE_STYLES = {
  licht: { bg: '#FFFFFF', bg2: '#F4F6FA', ink: '#16203A', muted: '#5D6884', heroBg: '#F4F6FA', heroInk: '#16203A', line: '#E1E6EF', btnInk: '#FFFFFF', display: 'Fraunces', body: 'Inter' },
  donker: { bg: '#101318', bg2: '#181C24', ink: '#F2EFE9', muted: '#A6ADBB', heroBg: '#0B0D11', heroInk: '#F2EFE9', line: '#262C38', btnInk: '#101318', display: 'Archivo', body: 'Inter' },
  fel: { bg: '#FFFFFF', bg2: '#F3F7DA', ink: '#121212', muted: '#4A4A4A', heroBg: '#D7F24A', heroInk: '#121212', line: '#E3E7C9', btnInk: '#FFFFFF', display: 'Bricolage Grotesque', body: 'Inter' }
};

function siteTemplate(i) {
  const b = BRANCHE_CONTENT[i.branche] || BRANCHE_CONTENT.overig;
  const st = SITE_STYLES[i.stijl] || SITE_STYLES.licht;
  const accent = i.stijl === 'fel' ? '#121212' : i.stijl === 'donker' ? '#E6B85C' : b.accent;
  const btnInk = i.stijl === 'donker' ? '#101318' : '#FFFFFF';
  const naam = esc(i.naam || 'Jouw bedrijf');
  const plaats = esc(i.plaats || '');
  const extraDiensten = String(i.diensten || '').split(/\n|,|;/).map(s => s.trim()).filter(Boolean).slice(0, 6);
  const diensten = extraDiensten.length ? extraDiensten.map(d => [d, '']) : b.diensten;
  const boek = safeUrl(i.boekingslink);
  const tel = String(i.telefoon || '').trim();
  const telHref = tel.replace(/[^\d+]/g, '');
  const ctaHref = boek || (telHref ? 'tel:' + telHref : '#contact');
  const slogan = esc(i.slogan || b.sub);
  const kop = esc(i.kop || b.kop);
  const fonts = [st.display, st.body].map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600;700;800').join('&');
  const contactKaarten = [
    tel ? `<h3>Telefoon</h3><p><a href="tel:${esc(telHref)}">${esc(tel)}</a></p>` : '<h3>Telefoon</h3><p>[telefoonnummer]</p>',
    i.email ? `<h3>E-mail</h3><p><a href="mailto:${esc(i.email)}">${esc(i.email)}</a></p>` : '<h3>E-mail</h3><p>[e-mailadres]</p>',
    `<h3>Adres</h3><p>${i.adres ? esc(i.adres) : '[adres]'}${plaats ? ', ' + plaats : ''}</p>`
  ].map(x => `<div class="card">${x}</div>`).join('');
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${naam}${plaats ? ' · ' + plaats : ''}</title>
<meta name="description" content="${naam}: ${slogan}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">
<style>
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:${st.bg};color:${st.ink};font-family:'${st.body}',system-ui,sans-serif;font-size:17px;line-height:1.6}
h1,h2,h3{font-family:'${st.display}',Georgia,serif;line-height:1.1;margin:0 0 .4em;letter-spacing:-.01em}
a{color:inherit}
.wrap{max-width:1080px;margin:0 auto;padding:0 22px}
header{position:sticky;top:0;z-index:5;background:${st.bg};border-bottom:1px solid ${st.line}}
header .wrap{display:flex;align-items:center;justify-content:space-between;height:66px;gap:16px}
.logo{font-family:'${st.display}',serif;font-weight:800;font-size:22px;text-decoration:none}
nav a{margin-left:20px;text-decoration:none;color:${st.muted};font-weight:600;font-size:15px}
.btn{display:inline-block;background:${accent};color:${btnInk};padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:700}
.btn.alt{background:transparent;color:${st.heroInk};border:2px solid currentColor}
.hero{background:${st.heroBg};color:${st.heroInk};padding:96px 0 88px;position:relative;overflow:hidden}
.hero h1{font-size:clamp(40px,7vw,76px);max-width:14ch}
.hero p{font-size:20px;max-width:46ch;opacity:.85;margin:0 0 28px}
.hero .acts{display:flex;gap:12px;flex-wrap:wrap}
.hero:after{content:"";position:absolute;right:-120px;top:-120px;width:420px;height:420px;border-radius:50%;background:${accent};opacity:.12}
section{padding:80px 0}
.eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:13px;font-weight:700;color:${accent === '#121212' ? st.muted : accent}}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;margin-top:28px}
.card{background:${st.bg2};border:1px solid ${st.line};border-radius:18px;padding:26px}
.card h3{font-size:22px}
.card p{margin:0;color:${st.muted}}
.split{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:start}
.panel{background:${st.bg2};border-radius:18px;padding:28px;border:1px solid ${st.line}}
.hours{width:100%;border-collapse:collapse}.hours td{padding:6px 0;border-bottom:1px solid ${st.line}}.hours td+td{text-align:right;color:${st.muted}}
.cta-band{background:${accent};color:${btnInk};border-radius:24px;padding:44px;display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap}
.cta-band h2{margin:0;font-size:32px}
.cta-band .btn{background:${btnInk};color:${accent}}
footer{border-top:1px solid ${st.line};padding:28px 0;color:${st.muted};font-size:14px}
footer .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
@media(max-width:760px){nav{display:none}.split{grid-template-columns:1fr}.hero{padding:64px 0}section{padding:56px 0}.cta-band{padding:30px}}
</style>
</head>
<body>
<header><div class="wrap"><a class="logo" href="#">${naam}</a><nav><a href="#diensten">Diensten</a><a href="#over">Over ons</a><a href="#contact">Contact</a></nav><a class="btn" href="${esc(ctaHref)}">${esc(b.cta)}</a></div></header>
<main>
<section class="hero"><div class="wrap">
<p class="eyebrow">${naam}${plaats ? ' · ' + plaats : ''}</p>
<h1>${kop}</h1>
<p>${slogan}</p>
<div class="acts"><a class="btn" href="${esc(ctaHref)}">${esc(b.cta)}</a><a class="btn alt" href="#diensten">Bekijk wat we doen</a></div>
</div></section>
<section id="diensten"><div class="wrap">
<p class="eyebrow">Diensten</p>
<h2>Waarvoor je bij ons terechtkunt</h2>
<div class="cards">${diensten.map(([t, d]) => `<div class="card"><h3>${esc(t)}</h3>${d ? `<p>${esc(d)}</p>` : '<p>[korte omschrijving]</p>'}</div>`).join('')}</div>
</div></section>
<section id="over" style="background:${st.bg2}"><div class="wrap split">
<div><p class="eyebrow">Over ons</p><h2>Persoonlijk en dichtbij</h2><p>[Hier komt jullie eigen verhaal: wie jullie zijn, sinds wanneer, en waarom klanten graag terugkomen. Dit vullen we samen in.]</p></div>
<div class="panel"><h3>Openingstijden</h3><table class="hours"><tr><td>Maandag t/m vrijdag</td><td>[tijden]</td></tr><tr><td>Zaterdag</td><td>[tijden]</td></tr><tr><td>Zondag</td><td>[tijden]</td></tr></table></div>
</div></section>
<section id="contact"><div class="wrap">
<div class="cta-band"><div><h2>${esc(b.cta)}?</h2><p style="margin:6px 0 0;opacity:.85">${boek ? 'Kies direct een moment dat je uitkomt.' : 'Bel, app of mail ons. We reageren snel.'}</p></div><a class="btn" href="${esc(ctaHref)}">${esc(b.cta)}</a></div>
<div class="cards" style="margin-top:36px">${contactKaarten}</div>
</div></section>
</main>
<footer><div class="wrap"><span>&copy; ${new Date().getFullYear()} ${naam}</span><span>Voorbeeldontwerp door ${esc(P().bedrijf)}. Teksten en foto's vullen we samen met jou in.</span></div></footer>
</body>
</html>`;
}

const POST_IDEAS = [
  { kanaal: 'instagram', thema: 'Voor en na', tekst: p => `Voor en na: zo ziet een website eruit die klanten oplevert.\n\nLinks: [oude situatie]. Rechts: de nieuwe site, snel op de telefoon, met een knop om direct te bellen of te boeken.\n\nBen jij ondernemer en twijfel je over je eigen site? Stuur me een berichtje, dan maak ik vrijblijvend een voorbeeld.\n\n${p.bedrijf} · ${p.slogan}`, tags: '#webdesign #ondernemen #lokaalondernemen #website' },
  { kanaal: 'linkedin', thema: 'Waarom een eigen website', tekst: p => `Veel lokale ondernemers zijn alleen via Facebook of Instagram te vinden. Prima om te beginnen, maar wie op Google zoekt naar een kapper of schilder in de buurt, komt ze dan niet tegen.\n\nEen eenvoudige website met je diensten, openingstijden en een belknop is vaak genoeg om dat te veranderen.\n\nIk bouw zulke sites onder de naam ${p.bedrijf}, binnen een week live. Ken jij iemand met een bedrijf zonder goede website? Ik hoor het graag.`, tags: '' },
  { kanaal: 'google', thema: 'Tip voor ondernemers', tekst: p => `Tip: zet je openingstijden, telefoonnummer en een link naar je website in je Google Bedrijfsprofiel. Dat is gratis en klanten vinden je sneller.\n\nHulp nodig met een website die daarbij past? ${p.bedrijf} regelt het voor je.`, tags: '' },
  { kanaal: 'instagram', thema: 'Achter de schermen', tekst: p => `Achter de schermen bij ${p.bedrijf}: vandaag een demo-site gebouwd voor een lokale ondernemer. Eerst de telefoonversie, want daar komen de meeste bezoekers vandaan.\n\nBenieuwd wat ik voor jouw bedrijf kan maken? Stuur een DM.`, tags: '#webdesign #achterdeschermen #mobilefirst' },
  { kanaal: 'linkedin', thema: 'Werkwijze', tekst: p => `Zo werk ik bij ${p.bedrijf}:\n\n1. Kort kennismaken: wat doe je en wie zijn je klanten?\n2. Ik maak een voorbeeldsite, zodat je meteen ziet hoe het wordt.\n3. Akkoord? Dan staat hij binnen een week live.\n4. Daarna regel ik updates en kleine wijzigingen.\n\nGeen technisch gedoe voor jou. Vragen? Stuur me een bericht.`, tags: '' },
  { kanaal: 'instagram', thema: 'Checklist', tekst: p => `3 dingen die elke website van een lokaal bedrijf nodig heeft:\n\n1. Je telefoonnummer bovenaan, aanklikbaar\n2. Openingstijden die kloppen\n3. Een knop om direct te boeken of te appen\n\nMist er één bij jouw site? ${p.bedrijf} helpt je.`, tags: '#ondernemerstips #website #lokaalondernemen' },
  { kanaal: 'google', thema: 'Aanbod', tekst: p => `${p.bedrijf}: websites voor ondernemers. Pakket Start vanaf ${eur(p.pakketten[0]?.prijs || 0)}, binnen een week live. Vraag vrijblijvend een voorbeeld aan.`, tags: '' },
  { kanaal: 'linkedin', thema: 'Mijlpaal', tekst: p => `Een mooie stap voor ${p.bedrijf}: [mijlpaal, bijvoorbeeld de eerste klant live]. Dank aan [klant] voor het vertrouwen.\n\nOp naar de volgende. Ken jij een ondernemer die een nieuwe website kan gebruiken?`, tags: '' }
];
function postTemplates(n = 3) {
  const p = P();
  const start = posts().length % POST_IDEAS.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const idea = POST_IDEAS[(start + i) % POST_IDEAS.length];
    out.push({ kanaal: idea.kanaal, thema: idea.thema, tekst: idea.tekst(p) + (idea.tags ? '\n\n' + idea.tags : '') });
  }
  return out;
}

function adviesTemplate() {
  const p = P();
  const m = metrics();
  const fase = currentPhase();
  const ms = nextMilestone();
  const nodig = Math.ceil(num(p.doelPerMaand, 4) / Math.max(0.01, num(p.conversie, 10) / 100));
  const regels = [];
  regels.push(`Stand van zaken\nJe zit in de fase "${fase.titel}". ${fase.doel}`);
  regels.push(`Cijfers\n${m.totaalLeads} leads, waarvan ${m.pijplijn} actief en ${m.klanten} klant. Deze week ${m.dezeWeek} van de ${p.weekdoel} aangesproken. Getekend deze maand: ${eur(m.getekendMaand)}. Terugkerend: ${eur(m.mrr)} per maand.`);
  const prio = [];
  if (m.totaalLeads < 30) prio.push(`Vul je leadlijst aan tot minstens 30 bedrijven. Bij ${p.conversie}% conversie heb je ongeveer ${nodig} gesprekken per maand nodig voor ${p.doelPerMaand} sites.`);
  if (m.dezeWeek < num(p.weekdoel, 10)) prio.push(`Spreek deze week nog ${Math.max(0, num(p.weekdoel, 10) - m.dezeWeek)} bedrijven aan. Neem altijd een demo mee: "ik heb al iets voor jullie gemaakt" werkt beter dan een visitekaartje.`);
  if (!sites().length) prio.push('Bouw eerst de demo voor Kapper Vertigo. Een warme lead met een demo is je snelste route naar klant nummer één.');
  if (m.klanten > 0 && m.abonnementen < m.klanten) prio.push(`Bied elke klant onderhoud aan (${eur(p.onderhoud)} per maand). Dat is je basis voor terugkerende omzet.`);
  if (ms) prio.push(`Volgende mijlpaal: ${ms.titel}.`);
  regels.push('Prioriteiten\n' + prio.map((x, i) => `${i + 1}. ${x}`).join('\n'));
  regels.push('Let op\nDe naam Wavemarrow zegt niet direct wat je doet. Noem altijd je slogan erbij ("' + p.slogan + '") en spel de naam uit op kaartjes en in gesprekken.');
  return regels.join('\n\n');
}

/* ================================================================== */
/* Offerte                                                             */
/* ================================================================== */
function quoteNumber() {
  const y = new Date().getFullYear();
  const n = quotes().filter(q => String(q.nummer || '').startsWith(`WEB-${y}-`)).length + 1;
  return `WEB-${y}-${String(n).padStart(3, '0')}`;
}
const QT = {
  nl: { offerte: 'Offerte', datum: 'Datum', geldig: 'Geldig tot', voor: 'Voor', oms: 'Omschrijving', bedrag: 'Bedrag', totaal: 'Totaal', excl: 'excl. btw', btw: 'Btw 21%', incl: 'Totaal incl. btw',
        kor: 'Vrijgesteld van btw op grond van de kleineondernemersregeling (KOR).', onderhoud: 'Onderhoud en hosting', pm: 'per maand', onderhoudTxt: 'Hosting, updates en kleine wijzigingen inbegrepen.',
        werkwijze: 'Werkwijze en voorwaarden', akkoordLink: 'Akkoord? Geef het online door via', ofReageer: ', of reageer op deze offerte.', reageer: 'Akkoord? Reageer op deze offerte of bel me even.',
        av: 'Op deze offerte zijn de algemene voorwaarden van Wavemarrow van toepassing (wavemarrow.nl/voorwaarden).', kvk: 'KVK', btwnr: 'Btw', inclTot: 'Totaal incl. 21% btw' },
  en: { offerte: 'Quote', datum: 'Date', geldig: 'Valid until', voor: 'For', oms: 'Description', bedrag: 'Amount', totaal: 'Total', excl: 'excl. VAT', btw: 'Dutch VAT 21%', incl: 'Total incl. VAT',
        kor: 'Exempt from VAT under the Dutch small business scheme (KOR).', onderhoud: 'Care and hosting', pm: 'per month', onderhoudTxt: 'Hosting, updates and small changes included.',
        werkwijze: 'How we work and terms', akkoordLink: 'Happy with it? Accept online at', ofReageer: ', or reply to this quote.', reageer: 'Happy with it? Reply to this quote or give me a call.',
        av: 'The terms and conditions of Wavemarrow apply to this quote (wavemarrow.com/terms).', kvk: 'Chamber of Commerce (KVK)', btwnr: 'VAT no.', inclTot: 'Total incl. 21% Dutch VAT' }
};
const qt = q => QT[q && q.taal === 'en' ? 'en' : 'nl'];
const fmtDateQ = (q, s) => (q && q.taal === 'en' && isDate(s) ? parseD(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : fmtDateLong(s));
const eurQ = (q, n) => (q && q.taal === 'en' ? new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(Number(n) || 0) : eur2(n));

function quoteDocHtml(q) {
  const p = P();
  const t = qt(q);
  const werkwijze = q.taal === 'en' ? WERKWIJZE_EN : p.voorwaarden;
  const totaal = quoteTotal(q);
  const btw = p.btwStatus === 'kor' ? 0 : Math.round(totaal * 21) / 100;
  const afzender = [p.eigenaar + (p.achternaam ? ' ' + p.achternaam : ''), p.adres, p.telefoon, p.email, p.domein].filter(Boolean).map(esc).join('<br>');
  return `<div class="doc">
  <div style="display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;align-items:flex-start">
    <div><div style="font-family:var(--font-display);font-weight:800;font-size:28px;letter-spacing:-.03em">${esc(p.bedrijf.toLowerCase())}<span style="color:#2340E8">.</span></div><div class="muted">${esc(p.slogan)}</div></div>
    <div style="text-align:right" class="muted">${afzender || '[jouw gegevens]'}${p.kvk ? `<br>${t.kvk} ` + esc(p.kvk) : `<br>${t.kvk} [nummer]`}${p.btwnummer ? `<br>${t.btwnr} ` + esc(p.btwnummer) : ''}</div>
  </div>
  <h2 style="margin-top:28px">${t.offerte} ${esc(q.nummer)}</h2>
  <p class="muted">${t.datum}: ${esc(fmtDateQ(q, q.datum))} · ${t.geldig}: ${esc(fmtDateQ(q, q.geldigTot))}</p>
  <p style="margin-top:14px"><strong>${t.voor}:</strong> ${esc(q.klant)}</p>
  ${q.intro ? `<p style="margin-top:12px;white-space:pre-wrap">${esc(q.intro)}</p>` : ''}
  <table>
    <thead><tr><th>${t.oms}</th><th class="r">${t.bedrag}</th></tr></thead>
    <tbody>${(q.regels || []).map(r => `<tr><td style="white-space:pre-wrap">${esc(r.omschrijving)}</td><td class="r">${esc(eurQ(q, r.bedrag))}</td></tr>`).join('')}</tbody>
    <tfoot>
      <tr><td><strong>${t.totaal} ${p.btwStatus === 'kor' ? '' : t.excl}</strong></td><td class="r"><strong>${esc(eurQ(q, totaal))}</strong></td></tr>
      ${p.btwStatus === 'kor' ? `<tr><td colspan="2" class="muted">${t.kor}</td></tr>` : `<tr><td>${t.btw}</td><td class="r">${esc(eurQ(q, btw))}</td></tr><tr><td><strong>${t.incl}</strong></td><td class="r"><strong>${esc(eurQ(q, totaal + btw))}</strong></td></tr>`}
    </tfoot>
  </table>
  ${num(q.onderhoud) > 0 ? `<p><strong>${t.onderhoud}:</strong> ${esc(eurQ(q, q.onderhoud))} ${t.pm}${p.btwStatus === 'kor' ? '' : ' ' + t.excl}. ${t.onderhoudTxt}</p>` : ''}
  ${werkwijze ? `<p style="margin-top:14px;white-space:pre-wrap"><strong>${t.werkwijze}:</strong> ${esc(werkwijze)}</p>` : ''}
  ${q.notitie ? `<p style="margin-top:12px;white-space:pre-wrap">${esc(q.notitie)}</p>` : ''}
  ${q.token && !q.ingetrokken ? `<p style="margin-top:22px">${t.akkoordLink} <a href="${esc(akkoordLink(q))}">${esc(akkoordLink(q))}</a>${t.ofReageer}</p>` : `<p style="margin-top:22px">${t.reageer}</p>`}
  <p class="muted" style="margin-top:6px">${t.av}</p>
  <p class="muted" style="margin-top:6px">${esc(p.eigenaar)} · ${esc(p.bedrijf)}</p>
</div>`;
}
function quoteText(q) {
  const p = P();
  const t = qt(q);
  const totaal = quoteTotal(q);
  const lines = [
    `${p.bedrijf} · ${t.offerte} ${q.nummer}`,
    `${t.datum}: ${fmtDateQ(q, q.datum)} · ${t.geldig}: ${fmtDateQ(q, q.geldigTot)}`,
    `${t.voor}: ${q.klant}`, ''
  ];
  if (q.intro) lines.push(q.intro, '');
  for (const r of q.regels || []) lines.push(`- ${r.omschrijving}: ${eurQ(q, r.bedrag)}`);
  lines.push('', `${t.totaal}${p.btwStatus === 'kor' ? ' (KOR)' : ' ' + t.excl}: ${eurQ(q, totaal)}`);
  if (p.btwStatus !== 'kor') lines.push(`${t.inclTot}: ${eurQ(q, Math.round(totaal * 121) / 100)}`);
  if (num(q.onderhoud) > 0) lines.push(`${t.onderhoud}: ${eurQ(q, q.onderhoud)} ${t.pm}`);
  if (q.notitie) lines.push('', q.notitie);
  if (q.token && !q.ingetrokken) lines.push('', `${t.akkoordLink} ${akkoordLink(q)}`);
  lines.push('', `${p.eigenaar} · ${[p.telefoon, p.email].filter(Boolean).join(' · ')}`);
  return lines.join('\n');
}
function quoteFileHtml(q) {
  return `<!doctype html><html lang="${q.taal === 'en' ? 'en' : 'nl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${qt(q).offerte} ${esc(q.nummer)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@800&family=Inter:wght@400;600&display=swap">
<style>:root{--font-display:'Bricolage Grotesque',sans-serif}body{margin:0;background:#EEF1F6;font-family:Inter,system-ui,sans-serif;padding:32px 16px}.doc{max-width:760px;margin:0 auto;background:#fff;color:#16203A;padding:44px;border-radius:12px;font-size:14px;line-height:1.55}.doc h2{font-family:var(--font-display)}table{width:100%;border-collapse:collapse;margin:14px 0}td,th{padding:8px 6px;border-bottom:1px solid #E2E6EE;text-align:left}.r{text-align:right}.muted{color:#5F6B85}@media print{body{background:#fff;padding:0}.doc{padding:0}}</style>
</head><body>${quoteDocHtml(q)}</body></html>`;
}
