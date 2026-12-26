/* ================================================================== */
/* Weergave                                                            */
/* ================================================================== */
const VIEWS = [
  { id: 'vandaag', naam: 'Vandaag' },
  { id: 'cofounder', naam: 'Cofounder' },
  { id: 'leads', naam: 'Leads' },
  { id: 'studio', naam: 'Studio' },
  { id: 'content', naam: 'Content' },
  { id: 'financien', naam: 'Financiën' },
  { id: 'groeiplan', naam: 'Groeiplan' },
  { id: 'instellingen', naam: 'Instellingen' }
];
const ui = {
  view: 'vandaag', leadQ: '', leadContact: 'alle', drawerLead: null, drawerTab: 'bezoek', confirmDel: '', device: 'desktop',
  postFilter: 'alle', drafts: {}, expanded: {}, calc: null, booted: false, pendingRender: false
};

let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}
function isEditing() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('form[data-guard]') && a.matches('input, textarea, select'));
}
function render() {
  if (!ui.booted) return;
  if (isEditing()) { ui.pendingRender = true; return; }
  ui.pendingRender = false;
  const active = document.activeElement;
  const focusId = active && active.id ? active.id : null;
  const sel = focusId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
  const log = $('#chatLog');
  const chatAtBottom = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const mainScroll = window.scrollY;

  const bm = $('#brandMark');
  if (bm) bm.innerHTML = esc(P().bedrijf.toLowerCase()) + '<i>.</i>';
  $('#nav').innerHTML = navHtml();
  const tb = $('#tabbar'); if (tb) tb.innerHTML = tabbarHtml();
  const ms2 = $('#moreSheet'); if (ms2) { ms2.className = 'more-sheet' + (ui.more ? ' open' : ''); ms2.innerHTML = moreSheetHtml(); }
  $('#sideFoot').innerHTML = sideFootHtml();
  const ms = $('#mobileStatus');
  ms.className = 'mobile-status pill ' + (AI.ok() ? 'ok' : '');
  ms.textContent = AI.label();
  $('#main').innerHTML = `<div class="view">${viewHtml()}</div>`;
  renderDrawer();
  tekenMinis();

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      if (sel && typeof el.setSelectionRange === 'function') { try { el.setSelectionRange(sel[0], sel[1]); } catch { /* niet elk veld */ } }
    }
  }
  const nlog = $('#chatLog');
  if (nlog && chatAtBottom) nlog.scrollTop = nlog.scrollHeight;
  if (Math.abs(window.scrollY - mainScroll) > 2) window.scrollTo(0, mainScroll);
}

function navHtml() {
  const m = metrics();
  const counts = {
    vandaag: tasks().filter(t => t.eigenaar === 'jij' && t.status !== 'klaar').length,
    leads: m.pijplijn,
    studio: sites().length,
    content: posts().filter(p => p.status !== 'geplaatst').length,
    financien: m.openOffertesN
  };
  return VIEWS.map(v => `<a href="#${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}>${icon(v.id)}<span>${v.naam}</span>${counts[v.id] ? `<span class="count">${counts[v.id]}</span>` : ''}</a>`).join('');
}
/* Telefoon: vier hoofdonderdelen in de tabbalk, de rest onder Meer */
const TAB_MAIN = ['vandaag', 'leads', 'cofounder', 'financien'];
function navCounts() {
  const m = metrics();
  return { vandaag: tasks().filter(t => t.eigenaar === 'jij' && t.status !== 'klaar').length, leads: m.pijplijn, financien: m.openOffertesN };
}
function tabbarHtml() {
  const c = navCounts();
  const more = VIEWS.filter(v => !TAB_MAIN.includes(v.id));
  const moreActive = more.some(v => v.id === ui.view);
  return TAB_MAIN.map(id => VIEWS.find(v => v.id === id)).map(v => `<a href="#${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}>${icon(v.id)}<span>${v.naam}</span>${c[v.id] ? `<span class="count">${c[v.id]}</span>` : ''}</a>`).join('')
    + `<button type="button" data-act="toggleMore" aria-expanded="${ui.more ? 'true' : 'false'}" aria-controls="moreSheet" ${moreActive && !ui.more ? 'aria-current="page"' : ''}>${icon('instellingen')}<span>Meer</span></button>`;
}
function moreSheetHtml() {
  return VIEWS.filter(v => !TAB_MAIN.includes(v.id)).map(v => `<a href="#${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}>${icon(v.id)}<span>${v.naam}</span></a>`).join('');
}
function sideFootHtml() {
  const opslag = { db: 'Gedeeld opgeslagen in Claude', local: 'Opgeslagen in deze browser', memory: 'Niet opgeslagen (tijdelijk)' }[Store.mode];
  const inst = DesktopApp.state === 'available' ? `<button class="btn primary" data-act="installApp">${icon('download')}Installeer als app</button>` : '';
  return `${inst}<div class="status-chip"><span class="dot ${run.running || chat.streaming ? 'ai pulse' : AI.ok() ? 'on' : ''}"></span><span>${run.running ? 'Cofounder is aan het werk…' : esc(AI.label())}</span></div>
    <div class="status-chip"><span class="dot ${Store.mode === 'memory' ? '' : 'on'}"></span><span>${esc(opslag)}${Store.readOnly ? ' · alleen lezen' : ''}</span></div>`;
}

function banners() {
  const out = [];
  if (Store.stale) out.push(`<div class="banner"><span>De gegevens zijn nog niet (volledig) bereikbaar. Wat je ziet kan verouderd zijn.</span></div>`);
  if (Store.mode === 'memory') out.push(`<div class="banner"><span>Deze browser staat opslaan niet toe. Wat je doet verdwijnt als je de pagina sluit. Maak een back-up via Instellingen.</span></div>`);
  if (Store.readOnly) out.push(`<div class="banner"><span>Je kijkt mee met alleen-lezen-rechten. Wijzigingen worden niet opgeslagen.</span></div>`);
  if (AI.blocked) out.push(`<div class="banner"><span>${esc(AI.blocked)}</span></div>`);
  return out.join('');
}

function viewHtml() {
  if (!Store.ready) return `<div class="empty"><span class="spinner"></span><p>Gegevens laden…</p></div>`;
  const isEmpty = !Store.get('meta', 'profile') && !leads().length && !tasks().length;
  if (isEmpty) return welcomeHtml();
  const fn = { vandaag: vandaagHtml, cofounder: cofounderHtml, leads: leadsHtml, studio: studioHtml, content: contentHtml, financien: financienHtml, groeiplan: groeiplanHtml, instellingen: instellingenHtml }[ui.view] || vandaagHtml;
  return banners() + fn();
}

function welcomeHtml() {
  return `<div class="welcome">
    <div><span class="brand-mark" style="font-size:34px">${esc(P().bedrijf.toLowerCase())}<i>.</i></span></div>
    <h1>Je hoofdkwartier staat klaar</h1>
    <p class="muted">Wavemarrow HQ is je AI-cofounder voor Wavemarrow. Elke dag plant hij met je mee, schrijft hij pitches, bouwt hij demo-sites, maakt hij content en houdt hij je cijfers en groeiplan bij. Jij doet waar een mens voor nodig is: aanspreken, gesprekken voeren en opleveren.</p>
    <div><h3 style="margin-bottom:8px">Het startpakket zet je plan erin:</h3>
    <ol class="muted"><li>Kapper Vertigo als eerste lead, met de demo als eerste taak voor je cofounder</li><li>Je volgende stappen: domein, KVK, visitekaartjes, leadlijst en 10 bedrijven per week</li><li>Drie pakketten als prijsvoorstel en een groeiplan van eerste klant tot opschalen</li></ol></div>
    <div class="row"><button class="btn primary big" data-act="installStarter">${icon('spark')}Zet Wavemarrow HQ op</button><button class="btn ghost" data-act="startEmpty">Leeg beginnen</button></div>
  </div>`;
}

/* ---------- Vandaag ---------- */
function groet() { const h = new Date().getHours(); return h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond'; }
function vandaagHtml() {
  const p = P();
  const m = metrics();
  const br = Store.get('meta', 'briefing');
  const brToday = br && br.datum === today();
  const jij = tasks().filter(t => t.eigenaar === 'jij');
  const jijOpen = jij.filter(t => t.status !== 'klaar').sort((a, b) => (a.due || '9') .localeCompare(b.due || '9') || a.aangemaakt - b.aangemaakt);
  const jijDone = jij.filter(t => t.status === 'klaar' && t.klaarOp && t.klaarOp > Date.now() - 864e5);
  const ai = tasks().filter(t => t.eigenaar === 'ai');
  const aiOpen = ai.filter(t => t.status !== 'klaar').sort((a, b) => a.aangemaakt - b.aangemaakt);
  const aiDone = ai.filter(t => t.status === 'klaar').sort((a, b) => (b.klaarOp || 0) - (a.klaarOp || 0)).slice(0, 4);
  const due = leads().filter(l => ACTIEF.includes(l.fase) && l.volgendeDatum && l.volgendeDatum <= addDays(today(), 2)).sort((a, b) => a.volgendeDatum.localeCompare(b.volgendeDatum));
  const weekPct = Math.min(100, Math.round(m.dezeWeek / Math.max(1, num(p.weekdoel, 10)) * 100));
  const datum = new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

  return `
  <section class="hero-run">
    <div style="min-width:0">
      <p class="eyebrow">${esc(datum)}</p>
      <h1 style="margin-top:4px">${groet()}, ${esc(p.eigenaar)}.</h1>
      <p class="sub">${run.running ? 'Je cofounder is aan het werk. Je kunt gewoon verder; de resultaten verschijnen hieronder.' : brToday ? 'Focus vandaag: ' + esc(br.focus || 'zie de briefing') : 'Start de werkdag: ik lees de stand van zaken, plan de dag en voer mijn eigen taken direct uit.'}</p>
      ${br && br.tekst ? `<div class="briefing"><div class="eyebrow">${brToday ? 'Briefing van vandaag' : 'Laatste briefing · ' + esc(fmtDate(br.datum))}${br.bron === 'ai' ? '' : ' · vaste regels'}</div>${esc(br.tekst)}</div>` : ''}
    </div>
    <div class="row">${run.running
      ? `<button class="btn big" data-act="stopRun">${icon('stop')}Stop</button>`
      : `<button class="btn primary big" data-act="startRun" ${Store.readOnly ? 'disabled' : ''}>${icon('spark')}${brToday ? 'Nog een ronde' : 'Start werkdag'}</button>`}</div>
    ${run.steps.length ? `<div class="runlog" aria-live="polite">${run.steps.map(s => `<div class="ln ${s.status}"><span class="t">${fmtTime(s.t)}</span><span class="s">${s.status === 'busy' ? '<span class="spinner" style="width:11px;height:11px"></span>' : s.status === 'warn' ? '!' : '✓'}</span><span>${esc(s.tekst)}</span></div>`).join('')}</div>` : ''}
  </section>

  <div class="kpis">
    <div class="kpi"><span class="eyebrow">Aangesproken deze week</span><span class="v">${m.dezeWeek}<small> / ${esc(p.weekdoel)}</small></span><div class="meter"><span style="width:${weekPct}%"></span></div></div>
    <div class="kpi"><span class="eyebrow">Actieve leads</span><span class="v">${m.pijplijn}</span><span class="small muted">${m.totaalLeads} in totaal · ${m.klanten} klant${m.klanten === 1 ? '' : 'en'}</span></div>
    <div class="kpi"><span class="eyebrow">Open offertes</span><span class="v">${eur(m.openOffertes)}</span><span class="small muted">${m.openOffertesN} offerte${m.openOffertesN === 1 ? '' : 's'}</span></div>
    <div class="kpi"><span class="eyebrow">Getekend deze maand</span><span class="v">${eur(m.getekendMaand)}</span><span class="small muted">${m.klantenMaand} van ${esc(p.doelPerMaand)} sites</span></div>
    <div class="kpi"><span class="eyebrow">Terugkerend per maand</span><span class="v">${eur(m.mrr)}</span><span class="small muted">${m.abonnementen} onderhoudsabonnement${m.abonnementen === 1 ? '' : 'en'}</span></div>
  </div>

  <div class="grid g-main">
    <div class="grid">
      <section class="panel">
        <div class="panel-head"><h2>Voor jou</h2><button class="btn sm" data-act="newTask">${icon('plus')}Taak</button></div>
        ${jijOpen.length || jijDone.length ? `<div class="tasklist">${jijOpen.map(taskRow).join('')}${jijDone.map(taskRow).join('')}</div>` : `<div class="empty">${icon('check')}<p>Geen open taken. Start de werkdag voor een nieuwe planning.</p></div>`}
      </section>
      <section class="panel">
        <div class="panel-head"><h2><span class="dot ai ${run.running ? 'pulse' : ''}"></span>Je cofounder</h2><span class="small muted">${p.autonomie === 'uitvoeren' ? 'Voert taken zelf uit' : 'Stelt taken voor'}</span></div>
        ${aiOpen.length || aiDone.length ? `<div class="tasklist">${aiOpen.map(taskRow).join('')}${aiDone.map(taskRow).join('')}</div>` : `<div class="empty">${icon('spark')}<p>Nog niets gedaan vandaag. Start de werkdag, dan gaat je cofounder aan de slag.</p></div>`}
      </section>
    </div>
    <div class="grid">
      <section class="panel">
        <div class="panel-head"><h3>Opvolgen</h3><a class="btn sm ghost" href="#leads">Alle leads</a></div>
        ${due.length ? `<div class="tasklist">${due.map(l => `<div class="task" style="grid-template-columns:minmax(0,1fr) auto"><div style="min-width:0"><button class="btn ghost sm" style="padding:0;min-height:0" data-act="openLead" data-id="${esc(l.id)}">${esc(l.naam)}</button><div class="det">${esc(l.volgendeActie || 'Contact opnemen')}</div></div><span class="pill ${l.volgendeDatum < today() ? 'bad' : l.volgendeDatum === today() ? 'warn' : ''}">${l.volgendeDatum < today() ? 'Te laat · ' : ''}${esc(fmtDate(l.volgendeDatum))}</span></div>`).join('')}</div>` : `<p class="muted small">Niets op te volgen de komende twee dagen. Geef leads een vervolgdatum, dan verschijnen ze hier.</p>`}
      </section>
      <section class="panel">
        <div class="panel-head"><h3>Pijplijn</h3></div>
        ${funnelHtml()}
      </section>
      <section class="panel">
        <div class="panel-head"><h3>Activiteit</h3></div>
        ${feedHtml(14)}
      </section>
    </div>
  </div>

  <section class="panel">
    <div class="panel-head"><h2>Afdelingen</h2><span class="small muted">Je cofounder werkt per afdeling; jij houdt de regie.</span></div>
    <div class="agents">${Object.entries(AFDELINGEN).map(([k, a]) => {
      const open = tasks().filter(t => t.afdeling === k && t.status !== 'klaar').length;
      const last = recentLog(200).find(e => e.afdeling === k);
      return `<div class="agent"><div class="agent-top"><span class="avatar">${esc(a.letter)}</span><div style="min-width:0"><strong>${esc(a.naam)}</strong><div class="small muted">${esc(a.rol)}</div></div><span class="pill" style="margin-left:auto">${open} open</span></div><div class="last">${last ? esc(last.tekst) : 'Nog geen activiteit.'}</div></div>`;
    }).join('')}</div>
  </section>`;
}

function taskRow(t) {
  const done = t.status === 'klaar';
  const l = leadById(t.leadId);
  const working = !!busy['task:' + t.id];
  const long = t.output && t.output.length > 320;
  const out = t.output ? (long && !ui.expanded[t.id] ? t.output.slice(0, 300) + '…' : t.output) : '';
  return `<div class="task ${done ? 'done' : ''}">
    <button class="tick" data-act="toggleTask" data-id="${esc(t.id)}" aria-label="${done ? 'Markeer als open' : 'Markeer als klaar'}: ${esc(t.titel)}">${done ? icon('check') : ''}</button>
    <div style="min-width:0">
      <div class="ttl">${esc(t.titel)}</div>
      ${t.detail && !done ? `<div class="det">${esc(t.detail)}</div>` : ''}
      <div class="meta">
        <span class="pill ${t.eigenaar === 'ai' ? 'ai' : 'jij'}">${t.eigenaar === 'ai' ? 'Cofounder' : 'Jij'}</span>
        <span class="pill">${esc((AFDELINGEN[t.afdeling] || AFDELINGEN.ops).naam)}</span>
        ${l ? `<button class="pill" style="border:0;cursor:pointer" data-act="openLead" data-id="${esc(l.id)}">${esc(l.naam)}</button>` : ''}
        ${t.due ? `<span class="pill ${!done && t.due < today() ? 'bad' : ''}">${esc(fmtDate(t.due))}</span>` : ''}
        ${working ? '<span class="pill ai"><span class="spinner" style="width:10px;height:10px"></span>Bezig</span>' : ''}
      </div>
      ${out ? `<div class="out">${esc(out)}${long ? ` <button class="btn ghost sm" data-act="expand" data-id="${esc(t.id)}">${ui.expanded[t.id] ? 'Minder' : 'Lees verder'}</button>` : ''}</div>` : ''}
    </div>
    <div class="row" style="gap:4px">
      ${t.eigenaar === 'ai' && !done && !working ? `<button class="btn ai sm" data-act="runTask" data-id="${esc(t.id)}" ${Store.readOnly ? 'disabled' : ''}>Uitvoeren</button>` : ''}
      <button class="icon-btn" data-act="delTask" data-id="${esc(t.id)}" aria-label="Verwijder taak">${icon('trash')}</button>
    </div>
  </div>`;
}

function feedHtml(n) {
  const items = recentLog(n);
  if (!items.length) return '<p class="muted small">Nog geen activiteit.</p>';
  const td = today();
  return `<div class="feed">${items.map(e => {
    const d = dstr(new Date(e.t));
    return `<div class="feed-item"><span class="t">${d === td ? fmtTime(e.t) : esc(fmtDate(d))}</span><div><b>${esc((AFDELINGEN[e.afdeling] || AFDELINGEN.ops).naam)}</b> <span class="pill ${e.wie === 'ai' ? 'ai' : 'jij'}" style="font-size:10.5px;padding:0 6px">${e.wie === 'ai' ? 'cofounder' : 'jij'}</span><br>${esc(e.tekst)}</div></div>`;
  }).join('')}</div>`;
}

function funnelHtml() {
  const L = leads();
  const counts = FASES.filter(f => f.id !== 'afgewezen').map(f => ({ ...f, n: L.filter(l => l.fase === f.id).length }));
  const max = Math.max(1, ...counts.map(c => c.n));
  const afg = L.filter(l => l.fase === 'afgewezen').length;
  return `<div class="funnel">${counts.map(c => `<div class="funnel-row ${c.id}"><span>${esc(c.naam)}</span><div class="funnel-bar"><span style="width:${c.n ? Math.max(3, c.n / max * 100) : 0}%"></span></div><span class="num">${c.n}</span></div>`).join('')}</div>${afg ? `<p class="small muted" style="margin-top:8px">${afg} afgewezen. Nee hoort erbij.</p>` : ''}`;
}

/* ---------- Cofounder (chat) ---------- */
const SUGGESTIES = [
  'Wat moet ik vandaag als eerste doen?',
  'Hoe pak ik het gesprek met Kapper Vertigo aan?',
  'Welke prijs vraag ik voor een kapper met een boekingssysteem?',
  'Maak een plan om deze maand 4 klanten te halen',
  'Zet Bakkerij De Korenaar in Leads, ze hebben alleen Facebook'
];
function cofounderHtml() {
  const msgs = chatMessages();
  const can = AI.ok();
  return `
  <div class="view-head"><div><h1>Cofounder</h1><p class="lead">Je zakenpartner die het hele bedrijf kent. Vraag om advies, laat leads of taken toevoegen, of denk hardop over prijzen en klanten.</p></div>
  ${msgs.length ? `<button class="btn ghost sm" data-act="clearChat">Gesprek wissen</button>` : ''}</div>
  ${!can ? `<section class="panel"><div class="empty">${icon('cofounder')}<p><strong>De chat heeft Claude nodig.</strong></p><p>${AI.inClaude ? 'Geef deze pagina toestemming om Claude te gebruiken; dat wordt gevraagd bij je eerste AI-actie. Herlaad de pagina als je eerder nee hebt gezegd.' : 'Open Wavemarrow HQ in Claude, of vul bij Instellingen een eigen Anthropic API-sleutel in.'} De rest van Wavemarrow HQ werkt ook zonder, met sjablonen.</p><a class="btn" href="#instellingen">Naar Instellingen</a></div></section>` : `
  <div class="chat">
    <div class="chat-log" id="chatLog">
      ${!msgs.length && !chat.streaming ? `<div class="empty" style="margin:auto">${icon('spark')}<p>Waar wil je over sparren? Kies een voorbeeld of typ zelf.</p></div>` : ''}
      ${msgs.map(m => `<div class="msg ${m.rol === 'jij' ? 'jij' : 'cofounder'}"><span class="who">${m.rol === 'jij' ? 'Jij' : 'Cofounder'} · ${fmtTime(m.t)}</span><div class="bubble">${esc(m.tekst)}</div>${m.acties && m.acties.length ? `<div class="acts">${m.acties.map(a => `<span class="pill ai">${icon('check')}${esc(a)}</span>`).join('')}</div>` : ''}</div>`).join('')}
      ${chat.streaming ? `<div class="msg cofounder"><span class="who">Cofounder · nu</span><div class="bubble" id="streamBubble">${esc(chat.text || 'Aan het nadenken…')}</div></div>` : ''}
    </div>
    <div class="chat-input">
      ${!msgs.length ? `<div class="suggest">${SUGGESTIES.map((s, i) => `<button class="btn sm" data-act="suggest" data-i="${i}">${esc(s)}</button>`).join('')}</div>` : ''}
      <form data-form="chat">
        <textarea class="input" id="chatInput" name="tekst" data-live="chatDraft" placeholder="Typ een bericht… (Enter om te versturen, Shift+Enter voor een nieuwe regel)" aria-label="Bericht aan je cofounder">${esc(chat.draft)}</textarea>
        ${chat.streaming ? `<button class="btn" type="button" data-act="stopChat">${icon('stop')}Stop</button>` : `<button class="btn primary" type="submit">Verstuur</button>`}
      </form>
    </div>
  </div>`}`;
}

/* ---------- Leads ---------- */
function leadsHtml() {
  const q = ui.leadQ.trim().toLowerCase();
  const cf = ui.leadContact;
  const contactOf = l => (CONTACT[l.contact] ? l.contact : 'onbekend');
  const L = leads().filter(l => (!q || [l.naam, l.plaats, l.adres, BRANCHE_NAAM[l.branche], l.notities].join(' ').toLowerCase().includes(q)) && (cf === 'alle' || contactOf(l) === cf));
  const cnt = k => leads().filter(l => k === 'alle' || contactOf(l) === k).length;
  const filt = [['alle', 'Alle'], ['pand', 'Langsgaan'], ['thuis', 'Vanuit huis'], ['onbekend', 'Nog niet bekeken']]
    .filter(([k]) => k !== 'onbekend' || cnt('onbekend'))
    .map(([k, n]) => `<button class="btn sm ${cf === k ? 'primary' : ''}" data-act="leadContact" data-k="${k}" aria-pressed="${cf === k}">${k === 'pand' ? icon('map') : ''}${esc(n)} <span class="num">${cnt(k)}</span></button>`).join('');
  return `
  <div class="view-head"><div><h1>Leads</h1><p class="lead">Je pijplijn van gevonden tot klant. Open een lead voor de pitch, demo en offerte. Doel: ${esc(P().weekdoel)} bedrijven per week aanspreken.</p></div>
  <div class="row"><button class="btn" data-act="fetchSite" ${SiteSync.busy ? 'disabled' : ''}>${icon('inbox')}Aanvragen ophalen</button><button class="btn" data-act="leadfinder">${icon('map')}Leadfinder</button><button class="btn" data-act="importLeads">${icon('inbox')}Lijst plakken</button><button class="btn primary" data-act="newLead">${icon('plus')}Lead</button></div></div>
  <div class="toolbar"><input class="input" id="leadQ" type="search" data-live="leadQ" placeholder="Zoek op naam, plaats of branche" value="${esc(ui.leadQ)}" aria-label="Zoek leads"><div class="row" style="gap:6px" role="group" aria-label="Filter op aanpak">${filt}</div><span class="small muted">${L.length} van ${leads().length} leads</span><span class="small muted" id="siteSyncStatus" style="margin-left:auto">Website: ${esc(siteSyncLabel())}</span></div>
  ${leads().length ? `<div class="board-wrap"><div class="board">${FASES.map(f => {
    const items = L.filter(l => l.fase === f.id).sort((a, b) => leadScore(b) - leadScore(a));
    return `<div class="col"><div class="col-head"><span>${esc(f.naam)}</span><span class="num">${items.length}</span></div>${items.map(leadCard).join('') || '<p class="small muted" style="padding:4px">Leeg</p>'}</div>`;
  }).join('')}</div></div>` : `<section class="panel"><div class="empty">${icon('leads')}<p>Nog geen leads. Gebruik de Leadfinder om bedrijven te zoeken in Google Maps, plak een lijst, of voeg er een toe.</p></div></section>`}`;
}
function contactPill(l) {
  const k = CONTACT[l.contact] ? l.contact : 'onbekend';
  if (k === 'onbekend') return '';
  return `<span class="pill ${k === 'pand' ? 'ok' : 'jij'}" title="${esc(CONTACT_UITLEG[k])}">${k === 'pand' ? icon('map') : ''}${esc(CONTACT[k])}</span>`;
}
function leadCard(l) {
  const s = leadScore(l);
  const idx = FASES.findIndex(f => f.id === l.fase);
  const next = FASES[idx + 1] && FASES[idx + 1].id !== 'afgewezen' ? FASES[idx + 1] : null;
  return `<div class="card" role="button" tabindex="0" data-act="openLead" data-id="${esc(l.id)}" aria-label="Open ${esc(l.naam)}">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><span class="nm">${esc(l.naam)}</span><span class="score ${scoreClass(s)}" title="Kans-score">${s}</span></div>
    <span class="sub">${esc(BRANCHE_NAAM[l.branche] || '')}${l.plaats ? ' · ' + esc(l.plaats) : ''}</span>
    <div class="tags">${contactPill(l)}<span class="pill ${l.webStatus === 'geen' || l.webStatus === 'facebook' ? 'warn' : ''}">${esc(WEBSTATUS[l.webStatus] || '')}</span>${l.pitch ? '<span class="pill ai">Pitch</span>' : ''}${l.siteId ? '<span class="pill ai">Demo</span>' : ''}${l.volgendeDatum ? `<span class="pill ${l.volgendeDatum < today() ? 'bad' : ''}">${esc(fmtDate(l.volgendeDatum))}</span>` : ''}</div>
    ${next && ACTIEF.includes(l.fase) ? `<div style="display:flex;justify-content:flex-end"><button class="btn ghost sm" data-act="advanceLead" data-id="${esc(l.id)}" data-fase="${next.id}">${esc(next.naam)} ${icon('arrow')}</button></div>` : ''}
  </div>`;
}

function renderDrawer() {
  const layer = $('#drawerLayer');
  const l = ui.drawerLead ? leadById(ui.drawerLead) : null;
  if (!l) { if (layer.innerHTML) layer.innerHTML = ''; ui.drawerLead = null; return; }
  const scroll = $('.drawer', layer) ? $('.drawer', layer).scrollTop : 0;
  const site = l.siteId ? Store.get('sites', l.siteId) : null;
  const q = quotes().filter(x => x.leadId === l.id);
  const tab = ui.drawerTab;
  const pitchTxt = l.pitch ? (tab === 'dm' ? l.pitch.dm : tab === 'email' ? `Onderwerp: ${l.pitch.onderwerp}\n\n${l.pitch.email}` : l.pitch.bezoek) : '';
  layer.innerHTML = `<div class="scrim" data-act="closeDrawer"></div>
  <aside class="drawer" tabindex="-1" role="dialog" aria-modal="true" aria-label="Lead ${esc(l.naam)}">
    <div class="sheet-head"><div style="min-width:0"><p class="eyebrow">${esc(BRANCHE_NAAM[l.branche] || '')}${l.plaats ? ' · ' + esc(l.plaats) : ''}</p><h2 style="font-size:24px;margin-top:2px">${esc(l.naam)}</h2></div>
      <div class="row" style="gap:4px"><button class="icon-btn" data-act="editLead" data-id="${esc(l.id)}" aria-label="Bewerk lead">${icon('edit')}</button><button class="icon-btn" data-act="closeDrawer" aria-label="Sluiten">${icon('x')}</button></div></div>
    <div><p class="eyebrow" style="margin-bottom:6px">Fase</p><div class="row" style="gap:6px">${FASES.map(f => `<button class="btn sm ${l.fase === f.id ? 'primary' : ''}" data-act="setFase" data-id="${esc(l.id)}" data-fase="${f.id}" aria-pressed="${l.fase === f.id}">${esc(f.naam)}</button>`).join('')}</div></div>
    <div class="row">
      <button class="btn ai" data-act="leadPitch" data-id="${esc(l.id)}" ${busy['pitch:' + l.id] ? 'disabled' : ''}>${busy['pitch:' + l.id] ? '<span class="spinner"></span>Schrijven…' : icon('spark') + (l.pitch ? 'Nieuwe pitch' : 'Schrijf pitch')}</button>
      ${site ? `<button class="btn" data-act="previewSite" data-id="${esc(site.id)}">${icon('studio')}Bekijk demo</button>` : `<button class="btn ai" data-act="newSite" data-lead="${esc(l.id)}">${icon('studio')}Bouw demo-site</button>`}
      <button class="btn" data-act="newQuote" data-lead="${esc(l.id)}">${icon('doc')}Offerte</button>
      ${l.fase === 'klant' && P().reviewLink ? `<button class="btn" data-act="askReview" data-id="${esc(l.id)}">${icon('copy')}Vraag om een review</button>${l.email ? `<a class="btn" href="${esc(reviewMailto(l))}">${icon('doc')}Mail reviewverzoek</a>` : ''}` : ''}
    </div>
    ${l.volgendeActie || l.volgendeDatum ? `<div class="briefing" style="margin:0;border-color:var(--accent);background:var(--accent-soft)"><div class="eyebrow" style="color:var(--accent)">Volgende stap${l.volgendeDatum ? ' · ' + esc(fmtDate(l.volgendeDatum)) : ''}</div>${esc(l.volgendeActie || 'Contact opnemen')}</div>` : ''}
    <div>
      <div class="tabs" role="tablist">${[['bezoek', 'Langsgaan'], ['dm', 'DM'], ['email', 'E-mail']].map(([k, n]) => `<button role="tab" aria-selected="${tab === k}" data-act="drawerTab" data-tab="${k}">${n}</button>`).join('')}</div>
      ${l.pitch ? `<div class="draft" style="margin-top:10px;border-top-left-radius:0"><div class="draft-head"><span>${l.pitch.bron === 'ai' ? 'Door je cofounder geschreven' : 'Sjabloon'} · ${esc(fmtDate(l.pitch.datum))}</span><button class="btn sm" data-act="copyPitch" data-id="${esc(l.id)}">${icon('copy')}Kopieer</button></div><div class="draft-body">${esc(pitchTxt)}</div></div>`
        : `<p class="muted small" style="margin-top:10px">Nog geen pitch. Laat je cofounder een bezoek-script, DM en e-mail schrijven die passen bij deze lead.</p>`}
    </div>
    <dl class="kv">
      <dt>Aanpak</dt><dd>${contactPill(l) || esc(CONTACT.onbekend)} <span class="small muted">${esc(CONTACT_UITLEG[CONTACT[l.contact] ? l.contact : 'onbekend'])}</span></dd>
      <dt>Online nu</dt><dd>${esc(WEBSTATUS[l.webStatus])}${safeUrl(l.website) ? ` · <a href="${esc(safeUrl(l.website))}" target="_blank" rel="noopener">bekijk site</a>` : l.website ? ' · ' + esc(l.website) : ''}</dd>
      <dt>Kans-score</dt><dd><span class="score ${scoreClass(leadScore(l))}">${leadScore(l)}/100</span></dd>
      ${l.telefoon ? `<dt>Telefoon</dt><dd class="mono">${esc(l.telefoon)}</dd>` : ''}
      ${l.email ? `<dt>E-mail</dt><dd>${esc(l.email)}</dd>` : ''}
      ${l.instagram ? `<dt>Social</dt><dd>${esc(l.instagram)}</dd>` : ''}
      ${l.adres ? `<dt>Adres</dt><dd>${esc(l.adres)}</dd>` : ''}
      ${l.boekingslink ? `<dt>Boekingssysteem</dt><dd>${safeUrl(l.boekingslink) ? `<a href="${esc(safeUrl(l.boekingslink))}" target="_blank" rel="noopener">${esc(l.boekingslink)}</a>` : esc(l.boekingslink)}</dd>` : ''}
      ${l.bron ? `<dt>Bron</dt><dd>${esc(l.bron)}</dd>` : ''}
      ${l.waarde ? `<dt>Geschatte waarde</dt><dd>${esc(eur(l.waarde))}</dd>` : ''}
      ${q.length ? `<dt>Offertes</dt><dd>${q.map(x => `<button class="btn ghost sm" style="padding:0 4px;min-height:0" data-act="viewQuote" data-id="${esc(x.id)}">${esc(x.nummer)} · ${esc(eur(quoteTotal(x)))} · ${esc(x.status)}</button>`).join(' ')}</dd>` : ''}
    </dl>
    ${l.notities ? `<div><p class="eyebrow" style="margin-bottom:4px">Notities</p><p style="white-space:pre-wrap">${esc(l.notities)}</p></div>` : ''}
    <div><p class="eyebrow" style="margin-bottom:6px">Logboek</p>
      <form data-form="leadNote" data-guard data-id="${esc(l.id)}" class="row" style="margin-bottom:10px;flex-wrap:nowrap"><input class="input" id="leadNoteInput" name="tekst" placeholder="Notitie, bijv. 'Langsgeweest, eigenaar volgende week terug'" aria-label="Notitie toevoegen" autocomplete="off"><button class="btn" type="submit">Voeg toe</button></form>
      <div class="history">${(l.history || []).slice().reverse().slice(0, 25).map(h => `<div><span class="muted mono">${esc(fmtDate(dstr(new Date(h.t))))}</span><span>${esc(h.tekst)}</span></div>`).join('')}</div>
    </div>
    <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:14px">
      ${ui.confirmDel === l.id ? `<span class="small">Lead definitief verwijderen?</span><div class="row"><button class="btn sm" data-act="cancelDel">Annuleer</button><button class="btn sm danger" data-act="delLead" data-id="${esc(l.id)}">Ja, verwijder</button></div>` : `<span></span><button class="btn ghost sm danger" data-act="askDel" data-id="${esc(l.id)}">${icon('trash')}Verwijder lead</button>`}
    </div>
  </aside>`;
  const d = $('.drawer', layer);
  if (d) d.scrollTop = scroll;
}

/* ---------- Studio ---------- */
function studioHtml() {
  const S = sites().sort((a, b) => b.aangemaakt - a.aangemaakt);
  return `
  <div class="view-head"><div><h1>Studio</h1><p class="lead">Demo-sites om mee te nemen naar een gesprek, gebouwd door Claude Code. "Ik heb al iets voor jullie gemaakt" werkt beter dan een visitekaartje.</p></div>
  <button class="btn primary" data-act="newSite">${icon('plus')}Nieuwe demo-site</button></div>
  ${S.length ? `<div class="sites">${S.map(s => {
    const l = leadById(s.leadId);
    return `<article class="site-card">
      <div class="site-thumb">${s.bouw === 'code'
        ? (s.status === 'klaar' ? `<iframe title="Voorbeeld van ${esc(s.naam)}" sandbox="allow-scripts" loading="lazy" tabindex="-1" src="${esc(s.url)}"></iframe>` : `<div class="empty" style="height:100%;margin:0">${icon('spark')}<p>Wacht op Claude Code</p></div>`)
        : `<iframe title="Voorbeeld van ${esc(s.naam)}" sandbox="" loading="lazy" tabindex="-1" srcdoc="${esc(s.html)}"></iframe>`}</div>
      <div class="site-info">
        <div style="display:flex;justify-content:space-between;gap:8px"><strong>${esc(s.naam)}</strong><span class="pill ${s.bron === 'sjabloon' ? '' : 'ai'}">${s.bouw === 'code' ? (s.status === 'klaar' ? 'Claude Code · live' : 'Claude Code · bezig') : s.bron === 'ai' ? 'Schets' : 'Sjabloon'}</span></div>
        <span class="small muted">${esc(BRANCHE_NAAM[s.branche] || '')} · stijl ${esc(s.stijl || 'licht')} · ${esc(fmtDate(dstr(new Date(s.aangemaakt))))}${l ? ` · lead <button class="btn ghost sm" style="padding:0 2px;min-height:0" data-act="openLead" data-id="${esc(l.id)}">${esc(l.naam)}</button>` : ''}</span>
        <div class="row" style="gap:6px">${s.bouw === 'code'
          ? (s.status === 'klaar' ? `<button class="btn sm primary" data-act="previewSite" data-id="${esc(s.id)}">Bekijk</button><a class="btn sm" href="${esc(s.url)}" target="_blank" rel="noopener">${icon('ext')}Live</a><button class="btn sm" data-act="copySiteLink" data-id="${esc(s.id)}">${icon('copy')}Link</button>` : `<button class="btn sm primary" data-act="previewSite" data-id="${esc(s.id)}">Opdracht</button><a class="btn sm" href="${esc(codeLink(s.prompt))}" target="_blank" rel="noopener">${icon('spark')}Start</a>`)
          : `<button class="btn sm primary" data-act="previewSite" data-id="${esc(s.id)}">Bekijk</button><button class="btn sm" data-act="downloadSite" data-id="${esc(s.id)}">${icon('download')}Download</button><button class="btn sm" data-act="copySite" data-id="${esc(s.id)}">${icon('copy')}HTML</button>`}
        ${ui.confirmDel === s.id ? `<button class="btn sm danger" data-act="delSite" data-id="${esc(s.id)}">Zeker?</button>` : `<button class="icon-btn" data-act="askDel" data-id="${esc(s.id)}" aria-label="Verwijder demo-site">${icon('trash')}</button>`}</div>
      </div>
    </article>`;
  }).join('')}</div>` : `<section class="panel"><div class="empty">${icon('studio')}<p>Nog geen demo-sites. Bouw er een voor Kapper Vertigo om mee te beginnen.</p><button class="btn primary" data-act="newSite">${icon('plus')}Nieuwe demo-site</button></div></section>`}
  <section class="panel"><h3>Zo gebruik je een demo</h3><ol class="muted" style="margin:8px 0 0;padding-left:20px;display:grid;gap:4px"><li>Open de demo op je telefoon en laat hem zien tijdens het gesprek.</li><li>Teksten tussen [haken] vul je samen met de ondernemer in; verzin geen reviews of jaartallen.</li><li>Claude Code bouwt elke demo in de repo onder <code>demos/</code>; na het mergen stuur je de live-link naar de ondernemer.</li></ol></section>`;
}

/* ---------- Content ---------- */
function contentHtml() {
  const f = ui.postFilter;
  const P_ = posts().filter(p => f === 'alle' || p.status === f).sort((a, b) => b.aangemaakt - a.aangemaakt);
  const k = busy.posts || crew.bezig;
  return `
  <div class="view-head"><div><h1>Content</h1><p class="lead">Je content-crew zoekt ideeën, schrijft posts en een reel-script, controleert de feiten en maakt er beelden en een video bij. Jij kijkt na, downloadt en plaatst.</p></div>
  <div class="row"><button class="btn" data-act="newPost">${icon('plus')}Zelf schrijven</button><button class="btn ai" data-act="genPosts" ${k ? 'disabled' : ''}>${k ? '<span class="spinner"></span>Crew is bezig…' : icon('spark') + 'Zet de crew aan het werk'}</button></div></div>
  ${crewHtml()}
  <div class="row">${[['alle', 'Alle'], ['idee', 'Idee'], ['klaar', 'Klaar om te plaatsen'], ['geplaatst', 'Geplaatst']].map(([id, n]) => `<button class="btn sm ${f === id ? 'primary' : ''}" data-act="postFilter" data-f="${id}">${n} <span class="mono">${id === 'alle' ? posts().length : posts().filter(p => p.status === id).length}</span></button>`).join('')}</div>
  ${P_.length ? `<div class="posts">${P_.map(p => `<article class="post">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="pill jij">${esc(KANALEN[p.kanaal] || p.kanaal)}${p.vorm === 'reel' ? ' · ' + VORMEN.reel : ''}</span><select class="input" style="width:auto;min-height:30px;padding:3px 8px;font-size:12.5px" data-change="postStatus" data-id="${esc(p.id)}" aria-label="Status">${['idee', 'klaar', 'geplaatst'].map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${{ idee: 'Idee', klaar: 'Klaar', geplaatst: 'Geplaatst' }[s]}</option>`).join('')}</select></div>
    <strong>${esc(p.thema)}</strong>
    ${beeldKaartHtml(p)}
    <div class="txt">${esc(p.tekst)}</div>
    ${checkHtml(p)}
    <div class="row" style="gap:6px;margin-top:auto"><button class="btn sm" data-act="copyPost" data-id="${esc(p.id)}">${icon('copy')}Kopieer</button><button class="btn sm ghost" data-act="editPost" data-id="${esc(p.id)}">${icon('edit')}Bewerk</button><button class="icon-btn" data-act="delPost" data-id="${esc(p.id)}" aria-label="Verwijder post">${icon('trash')}</button>${p.bron === 'ai' ? '<span class="pill ai" style="margin-left:auto">Claude</span>' : ''}</div>
  </article>`).join('')}</div>` : `<section class="panel"><div class="empty">${icon('content')}<p>${posts().length ? 'Geen posts met deze status.' : 'Nog geen content. Zet je content-crew aan het werk voor drie posts.'}</p></div></section>`}`;
}

/* ---------- Financiën ---------- */
function calcState() {
  const p = P();
  if (!ui.calc) ui.calc = { sites: num(p.doelPerMaand, 4), conversie: num(p.conversie, 10), prijs: Math.round(p.pakketten.reduce((s, k) => s + num(k.prijs), 0) / p.pakketten.length), onderhoudPct: 60 };
  return ui.calc;
}
function financienHtml() {
  const p = P();
  const m = metrics();
  const c = calcState();
  const aanspreken = Math.ceil(c.sites / Math.max(0.01, c.conversie / 100));
  const omzetMaand = c.sites * c.prijs;
  const mrr12 = Math.round(c.sites * 12 * (c.onderhoudPct / 100)) * num(p.onderhoud);
  const Q = quotes().sort((a, b) => String(b.datum).localeCompare(String(a.datum)) || b.aangemaakt - a.aangemaakt);
  return `
  <div class="view-head"><div><h1>Financiën</h1><p class="lead">Offertes, getekende omzet en terugkerende inkomsten. Prijzen pas je aan bij Instellingen.</p></div>
  <button class="btn primary" data-act="newQuote">${icon('plus')}Nieuwe offerte</button></div>
  <div class="kpis four">
    <div class="kpi"><span class="eyebrow">Getekend deze maand</span><span class="v">${eur(m.getekendMaand)}</span></div>
    <div class="kpi"><span class="eyebrow">Getekend totaal</span><span class="v">${eur(m.getekendTotaal)}</span></div>
    <div class="kpi"><span class="eyebrow">Open offertes</span><span class="v">${eur(m.openOffertes)}</span></div>
    <div class="kpi"><span class="eyebrow">Terugkerend per maand</span><span class="v">${eur(m.mrr)}</span><span class="small muted">${eur(m.mrr * 12)} per jaar</span></div>
  </div>
  <div class="grid g2">
    <section class="panel"><div class="panel-head"><h3>Omzet per week</h3><span class="small muted">getekende offertes</span></div>${weekChart()}</section>
    <section class="panel"><div class="panel-head"><h3>Rekenhulp: wat is er nodig?</h3></div>
      <div class="form-grid">
        <label class="field">Sites per maand<input class="input num" type="number" min="1" max="50" id="calcSites" data-live="calc" data-k="sites" value="${esc(c.sites)}"></label>
        <label class="field">Conversie (%)<input class="input num" type="number" min="1" max="100" id="calcConv" data-live="calc" data-k="conversie" value="${esc(c.conversie)}"></label>
        <label class="field">Gemiddelde prijs (€)<input class="input num" type="number" min="0" step="50" id="calcPrijs" data-live="calc" data-k="prijs" value="${esc(c.prijs)}"></label>
        <label class="field">Neemt onderhoud (%)<input class="input num" type="number" min="0" max="100" id="calcOnd" data-live="calc" data-k="onderhoudPct" value="${esc(c.onderhoudPct)}"></label>
      </div>
      <div class="grid g3" style="margin-top:14px;gap:10px">
        <div><span class="eyebrow">Aanspreken</span><div class="kpi" style="padding:10px 12px;margin-top:4px"><span class="v" style="font-size:22px">${aanspreken}<small> /mnd</small></span><span class="small muted">≈ ${Math.ceil(aanspreken / 4.33)} per week</span></div></div>
        <div><span class="eyebrow">Omzet</span><div class="kpi" style="padding:10px 12px;margin-top:4px"><span class="v" style="font-size:22px">${eur(omzetMaand)}</span><span class="small muted">per maand</span></div></div>
        <div><span class="eyebrow">Na 12 maanden</span><div class="kpi" style="padding:10px 12px;margin-top:4px"><span class="v" style="font-size:22px">${eur(mrr12)}</span><span class="small muted">terugkerend p/m</span></div></div>
      </div>
      <p class="small muted" style="margin-top:10px">Rekenvoorbeeld op basis van je eigen aannames, geen voorspelling. Onderhoud: ${eur(p.onderhoud)} per klant per maand.</p>
    </section>
  </div>
  <section class="panel"><div class="panel-head"><h3>Pakketten</h3><a class="btn sm ghost" href="#instellingen">Aanpassen</a></div>
    <div class="packages">${p.pakketten.map(k => `<div class="package"><span class="eyebrow">${esc(k.naam)}</span><span class="price">${esc(eur(k.prijs))}</span><p class="small muted">${esc(k.omschrijving)}</p></div>`).join('')}</div>
    <p class="small muted" style="margin-top:10px">Plus onderhoud en hosting: ${esc(eur(p.onderhoud))} per maand. Bedragen ${p.btwStatus === 'kor' ? 'zonder btw (KOR)' : 'exclusief btw'}. Dit zijn startprijzen als voorstel; kijk wat lokale concurrenten vragen en stel bij.</p>
  </section>
  <section class="panel"><div class="panel-head"><h3>Offertes</h3></div>
    ${Q.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nummer</th><th>Klant</th><th class="r">Bedrag</th><th class="r">Onderhoud</th><th>Datum</th><th>Status</th><th></th></tr></thead><tbody>
    ${Q.map(q => `<tr><td class="mono">${esc(q.nummer)}</td><td>${esc(q.klant)}</td><td class="r num">${esc(eur(quoteTotal(q)))}</td><td class="r num">${num(q.onderhoud) ? esc(eur(q.onderhoud)) + '/m' : '–'}</td><td>${esc(fmtDate(q.datum))}</td>
      <td><select class="input" style="width:auto;min-height:30px;padding:3px 8px;font-size:12.5px" data-change="quoteStatus" data-id="${esc(q.id)}" aria-label="Status van ${esc(q.nummer)}">${['concept', 'verstuurd', 'akkoord', 'afgewezen'].map(s => `<option value="${s}" ${q.status === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></td>
      <td class="r"><button class="btn sm" data-act="viewQuote" data-id="${esc(q.id)}">Bekijk</button></td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty">${icon('doc')}<p>Nog geen offertes. Maak er een vanuit een lead of met de knop hierboven.</p></div>`}
  </section>`;
}
function weekChart() {
  const p = P();
  const weeks = [];
  let w = addDays(weekStart(), -7 * 7);
  for (let i = 0; i < 12; i++) { weeks.push(w); w = addDays(w, 7); }
  const cur = weekStart();
  const vals = weeks.map(ws => quotes().filter(q => q.status === 'akkoord' && q.akkoordOp && weekStart(q.akkoordOp) === ws).reduce((s, q) => s + quoteTotal(q), 0));
  const gem = p.pakketten.reduce((s, k) => s + num(k.prijs), 0) / Math.max(1, p.pakketten.length);
  const target = num(p.doelPerMaand, 4) * gem / 4.33;
  const max = Math.max(target * 1.25, ...vals, 100);
  const W = 560, H = 200, L = 52, R = 10, T = 12, B = 28;
  const bw = (W - L - R) / weeks.length;
  const y = v => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 2, max].map(v => Math.round(v / 50) * 50);
  return `<div style="overflow-x:auto"><svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Getekende omzet per week, met het weekdoel als stippellijn">
    ${ticks.map(t => `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 3}" text-anchor="end">${t >= 1000 ? (t / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 }) + 'k' : t}</text>`).join('')}
    ${weeks.map((ws, i) => {
      const v = vals[i];
      const x = L + i * bw + bw * 0.18;
      const h = Math.max(v ? 2 : 0, (H - T - B) * v / max);
      return `${ws > cur ? '' : `<rect class="bar" x="${x}" y="${H - B - h}" width="${bw * 0.64}" height="${h}" rx="3"><title>Week van ${fmtDate(ws)}: ${eur(v)}</title></rect>`}
        ${i % 2 === 0 || ws === cur ? `<text x="${x + bw * 0.32}" y="${H - 10}" text-anchor="middle" ${ws === cur ? 'style="font-weight:700"' : ''}>${ws === cur ? 'nu' : fmtDate(ws)}</text>` : ''}`;
    }).join('')}
    <line class="target" x1="${L}" x2="${W - R}" y1="${y(target)}" y2="${y(target)}"/>
  </svg></div>
  <div class="legend"><span><i style="background:var(--accent)"></i>Getekend</span><span><i style="background:transparent;border-top:2px dashed var(--ai);height:0;border-radius:0"></i>Weekdoel ≈ ${esc(eur(target))}</span></div>`;
}

/* ---------- Groeiplan ---------- */
function groeiplanHtml() {
  const cur = currentPhase();
  const memo = Store.get('meta', 'memo');
  return `
  <div class="view-head"><div><h1>Groeiplan</h1><p class="lead">Van eerste klant naar volwaardig bedrijf, in vijf fases. Mijlpalen met een cijfer vinken zichzelf af; de rest vink je zelf af.</p></div></div>
  <div class="grid g-main">
    <div class="phases">${PLAN.map((f, i) => {
      const done = f.mijlpalen.filter(msDone).length;
      const all = done === f.mijlpalen.length;
      const isCur = f.id === cur.id && !all;
      return `<section class="phase ${isCur ? 'current' : ''} ${all ? 'done' : ''}">
        <div class="phase-head"><span class="phase-no">${all ? icon('check').replace('<svg', '<svg width="16" height="16"') : i}</span><div style="min-width:0"><h3>${esc(f.titel)}</h3><p class="small muted">${esc(f.doel)}</p></div><span class="pill ${all ? 'ok' : isCur ? 'jij' : ''}">${done}/${f.mijlpalen.length}</span></div>
        <div class="ms">${f.mijlpalen.map(ms => {
          const d = msDone(ms);
          return `<div class="ms-item ${d ? 'done' : ''}"><button class="tick" ${ms.auto ? 'disabled title="Gaat automatisch op basis van je cijfers"' : `data-act="toggleMs" data-id="${esc(ms.id)}"`} aria-label="${esc(ms.titel)}${d ? ' (klaar)' : ''}">${d ? icon('check') : ''}</button><span><span class="t">${esc(ms.titel)}</span>${ms.auto ? ' <span class="pill" style="font-size:10.5px">automatisch</span>' : ''}</span></div>`;
        }).join('')}</div>
      </section>`;
    }).join('')}</div>
    <div class="grid">
      <section class="panel"><div class="panel-head"><h3>${icon('spark').replace('<svg', '<svg width="16" height="16"')}Memo van je CEO-agent</h3></div>
        ${memo && memo.tekst ? `<p class="small muted" style="margin-bottom:8px">${esc(fmtDateLong(memo.datum))} · ${memo.bron === 'ai' ? 'door Claude' : 'vaste regels'}</p><div class="memo" id="memoText">${esc(memo.tekst)}</div>` : '<p class="muted small">Laat je CEO-agent een eerlijk memo schrijven: waar sta je, wat zijn de prioriteiten, en wat is het grootste risico?</p>'}
        ${busy.memo ? `<div class="memo" id="memoStream" style="margin-top:10px">${esc(ui.memoStream || 'Aan het nadenken…')}</div>` : ''}
        <form data-form="memo" data-guard class="grid" style="margin-top:14px;gap:8px"><input class="input" name="vraag" id="memoVraag" placeholder="Optioneel: een specifieke vraag, bijv. 'Moet ik me op kappers richten?'" aria-label="Vraag aan je CEO-agent"><button class="btn ai" type="submit" ${busy.memo ? 'disabled' : ''}>${busy.memo ? '<span class="spinner"></span>Schrijven…' : icon('spark') + 'Schrijf memo'}</button></form>
      </section>
      <section class="panel"><h3>Aandachtspunten uit je plan</h3>
        <ul class="muted" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px">
          <li><strong style="color:var(--ink)">Naam en slogan samen.</strong> Wavemarrow zegt niet direct wat je doet. Zet de slogan er altijd bij, op kaartjes, site en offertes.</li>
          <li><strong style="color:var(--ink)">Spelling.</strong> De naam is Engels en niet voor iedereen makkelijk. Spel hem uit in gesprekken en laat je kaartje achter.</li>
          <li><strong style="color:var(--ink)">Domeinen.</strong> wavemarrow.nl en wavemarrow.com zijn van jou. Laat .com doorverwijzen naar .nl en maak een e-mailadres op je eigen domein.</li>
          <li><strong style="color:var(--ink)">KVK.</strong> Check de naam in het KVK-register voor je je inschrijft.</li>
          <li><strong style="color:var(--ink)">Geen plaatsnaam.</strong> Kaartjes en site zonder plaatsnaam, zodat ze meeverhuizen.</li>
          <li><strong style="color:var(--ink)">Focus.</strong> Faceless channels leveren vrijwel niets op; een uur extra in webdesign levert meer op.</li>
        </ul>
      </section>
    </div>
  </div>`;
}

/* ---------- Instellingen ---------- */
function dv(name, fallback) {
  const d = ui.drafts.profile;
  return d && Object.prototype.hasOwnProperty.call(d, name) ? d[name] : fallback;
}
function instellingenHtml() {
  const p = P();
  const f = (name, label, type = 'text', extra = '') => `<label class="field">${label}<input class="input" type="${type}" name="${name}" id="pf_${name}" value="${esc(dv(name, p[name]))}" ${extra}></label>`;
  const keySet = !!lsGet(KEY_LS);
  return `
  <div class="view-head"><div><h1>Instellingen</h1><p class="lead">Je bedrijfsgegevens, prijzen en doelen. Je cofounder gebruikt dit in alles wat hij schrijft.</p></div></div>
  <form class="panel" data-form="profile" data-guard id="profileForm">
    <div class="panel-head"><h2>Bedrijf</h2><button class="btn primary" type="submit" ${Store.readOnly ? 'disabled' : ''}>Opslaan</button></div>
    <div class="form-grid">
      ${f('bedrijf', 'Bedrijfsnaam', 'text', 'required maxlength="60"')}
      ${f('slogan', 'Slogan', 'text', 'maxlength="80"')}
      ${f('eigenaar', 'Voornaam', 'text', 'required maxlength="40"')}
      ${f('achternaam', 'Achternaam', 'text', 'maxlength="60"')}
      ${f('telefoon', 'Telefoon (06)', 'tel', 'maxlength="30"')}
      ${f('email', 'E-mail', 'email', 'maxlength="80"')}
      ${f('domein', 'Domein', 'text', 'placeholder="bijv. wavemarrow.nl" maxlength="80"')}
      ${f('kvk', 'KVK-nummer', 'text', 'maxlength="12"')}
      ${f('werkgebied', 'Werkgebied', 'text', 'placeholder="bijv. Middelburg en omstreken" maxlength="80"')}
      ${f('adres', 'Zakelijk adres (voor offertes)', 'text', 'placeholder="Straat 1, 4381 AB Vlissingen" maxlength="120"')}
      ${f('btwnummer', 'Btw-nummer (btw-id)', 'text', 'placeholder="NL000099998B57" maxlength="20"')}
      ${f('reviewLink', 'Link voor Google-reviews', 'url', 'placeholder="https://search.google.com/local/writereview?placeid=…" maxlength="300"')}
      <label class="field">Btw<select class="input" name="btwStatus" id="pf_btwStatus"><option value="excl" ${dv('btwStatus', p.btwStatus) === 'excl' ? 'selected' : ''}>Prijzen excl. 21% btw</option><option value="kor" ${dv('btwStatus', p.btwStatus) === 'kor' ? 'selected' : ''}>Kleineondernemersregeling (geen btw)</option></select></label>
      <label class="field full">Propositie (wat je doet en voor wie)<textarea class="input" name="propositie" id="pf_propositie" maxlength="600">${esc(dv('propositie', p.propositie))}</textarea></label>
      <label class="field full">Doelgroep<textarea class="input" name="doelgroep" id="pf_doelgroep" style="min-height:60px" maxlength="400">${esc(dv('doelgroep', p.doelgroep))}</textarea></label>
    </div>
    <h3 style="margin:22px 0 10px">Doelen en werkwijze</h3>
    <div class="form-grid">
      ${f('weekdoel', 'Bedrijven aanspreken per week', 'number', 'min="1" max="200"')}
      ${f('doelPerMaand', 'Sites per maand (doel)', 'number', 'min="1" max="100"')}
      ${f('conversie', 'Verwachte conversie (%)', 'number', 'min="1" max="100"')}
      <label class="field">Autonomie van je cofounder<select class="input" name="autonomie" id="pf_autonomie"><option value="uitvoeren" ${dv('autonomie', p.autonomie) === 'uitvoeren' ? 'selected' : ''}>Voert eigen taken direct uit</option><option value="voorstellen" ${dv('autonomie', p.autonomie) === 'voorstellen' ? 'selected' : ''}>Stelt voor, ik keur goed</option></select></label>
    </div>
    <h3 style="margin:22px 0 10px">Pakketten en prijzen</h3>
    <div class="grid" style="gap:10px">
      ${p.pakketten.map((k, i) => `<div class="form-grid" style="grid-template-columns:minmax(0,1fr) 130px;padding:12px;border:1px solid var(--line);border-radius:10px">
        <label class="field">Naam<input class="input" name="pk_naam_${i}" id="pf_pk_naam_${i}" value="${esc(dv('pk_naam_' + i, k.naam))}" maxlength="30"></label>
        <label class="field">Prijs (€)<input class="input num" type="number" min="0" step="5" name="pk_prijs_${i}" id="pf_pk_prijs_${i}" value="${esc(dv('pk_prijs_' + i, k.prijs))}"></label>
        <label class="field full">Omschrijving<textarea class="input" style="min-height:56px" name="pk_oms_${i}" id="pf_pk_oms_${i}" maxlength="300">${esc(dv('pk_oms_' + i, k.omschrijving))}</textarea></label>
      </div>`).join('')}
      <div class="form-grid">${f('onderhoud', 'Onderhoud en hosting per maand (€)', 'number', 'min="0" step="1"')}</div>
      <label class="field">Werkwijze en voorwaarden (op offertes)<textarea class="input" name="voorwaarden" id="pf_voorwaarden" maxlength="1000">${esc(dv('voorwaarden', p.voorwaarden))}</textarea></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:16px">${ui.drafts.profile ? '<span class="small muted">Niet-opgeslagen wijzigingen</span>' : ''}<button class="btn primary" type="submit" ${Store.readOnly ? 'disabled' : ''}>Opslaan</button></div>
  </form>

  <section class="panel"><div class="panel-head"><h2>AI</h2><span class="pill ${AI.ok() ? 'ok' : ''}">${esc(AI.label())}</span></div>
    ${AI.mode === 'claude' && !AI.blocked ? '<p class="muted">Wavemarrow HQ gebruikt Claude via je eigen Claude-account. Bij je eerste AI-actie vraagt Claude om toestemming.</p>'
      : AI.inClaude ? `<p class="muted">${AI.blocked ? esc(AI.blocked) : 'Claude is hier niet beschikbaar.'} Alle functies werken met sjablonen.</p>`
      : `<p class="muted" style="margin-bottom:12px">Buiten Claude kun je een eigen Anthropic API-sleutel gebruiken. De sleutel blijft alleen in deze browser en gaat rechtstreeks naar api.anthropic.com. Gebruik dit alleen op je eigen apparaat.</p>
      <form data-form="apiKey" data-guard class="form-grid">
        <label class="field">API-sleutel<input class="input" type="password" name="key" id="apiKeyInput" placeholder="${keySet ? 'Sleutel is ingesteld' : 'sk-ant-…'}" autocomplete="off"></label>
        <label class="field">Model<input class="input" name="model" id="apiModelInput" value="${esc(lsGet(MODEL_LS) || 'claude-opus-5-5')}"></label>
        <div class="row full"><button class="btn primary" type="submit">Opslaan</button>${keySet ? '<button class="btn danger" type="button" data-act="removeKey">Sleutel verwijderen</button>' : ''}</div>
      </form>`}
  </section>

  <section class="panel"><div class="panel-head"><h2>App</h2><span class="pill ${DesktopApp.state === 'installed' ? 'ok' : ''}">${DesktopApp.state === 'installed' ? 'Geïnstalleerd' : DesktopApp.state === 'available' ? 'Te installeren' : 'Alleen in de desktopapp'}</span></div>
    ${DesktopApp.state === 'available' ? `<p class="muted" style="margin-bottom:12px">Installeer Wavemarrow HQ als eigen app met een eigen venster en icoon. Je gegevens en Claude werken daar hetzelfde, en je houdt Claude los ernaast open.</p><button class="btn primary" data-act="installApp">${icon('download')}Installeer als app</button>`
      : DesktopApp.state === 'installed' ? '<p class="muted">Wavemarrow HQ staat als app op deze computer. Open hem vanuit je programma\'s of Dock.</p>'
      : '<p class="muted">Open deze pagina in de Claude-desktopapp (Mac of Windows) om Wavemarrow HQ als eigen app te installeren.</p>'}
  </section>

  <section class="panel"><div class="panel-head"><h2>Gegevens</h2><span class="small muted">${esc({ db: 'Gedeeld opgeslagen in Claude: iedereen met wie je deze pagina deelt als bewerker ziet dezelfde gegevens.', local: 'Opgeslagen in deze browser.', memory: 'Niet opgeslagen.' }[Store.mode])}</span></div>
    <div class="row">
      <button class="btn" data-act="exportData">${icon('download')}Back-up downloaden</button>
      <button class="btn" data-act="copyData">${icon('copy')}Back-up kopiëren</button>
      <label class="btn" for="importFile" style="cursor:pointer">${icon('inbox')}Back-up terugzetten</label>
      <input type="file" id="importFile" accept=".json,application/json" hidden data-change="importFile">
      ${!leadById('l-vertigo') ? `<button class="btn" data-act="installStarter">Startpakket toevoegen</button>` : ''}
    </div>
    <div class="row" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)">
      ${ui.confirmDel === 'reset' ? `<span>Alles wissen? Dit verwijdert alle leads, taken, sites, posts en offertes.</span><button class="btn sm" data-act="cancelDel">Annuleer</button><button class="btn sm danger" data-act="resetAll">Ja, wis alles</button>` : `<button class="btn ghost danger" data-act="askDel" data-id="reset" ${Store.readOnly ? 'disabled' : ''}>${icon('trash')}Alles wissen</button>`}
    </div>
  </section>`;
}
