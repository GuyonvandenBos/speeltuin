/* ================================================================== */
/* Modals                                                              */
/* ================================================================== */
let modalOnClose = null;
function openModal(html, { wide = false, onClose = null } = {}) {
  const layer = $('#modalLayer');
  layer.innerHTML = `<div class="scrim modal-scrim" data-act="closeModal"></div><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  modalOnClose = onClose;
  const first = $('.modal input:not([type=hidden]):not([readonly]), .modal textarea:not([readonly]), .modal select', layer);
  (first || $('.modal', layer)).focus({ preventScroll: true });
}
function closeModal() {
  const layer = $('#modalLayer');
  if (!layer.innerHTML) return;
  layer.innerHTML = '';
  if (modalOnClose) { const f = modalOnClose; modalOnClose = null; f(); }
  if (ui.pendingRender) scheduleRender();
}
const modalOpen = () => !!$('#modalLayer').innerHTML;
const head = (title, sub = '') => `<div class="sheet-head"><div><h2>${title}</h2>${sub ? `<p class="small muted" style="margin-top:4px">${sub}</p>` : ''}</div><button class="icon-btn" type="button" data-act="closeModal" aria-label="Sluiten">${icon('x')}</button></div>`;
const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;

/* ---------- Lead toevoegen / bewerken ---------- */
function leadForm(l) {
  const v = l || { branche: 'kapper', webStatus: 'onbekend', fase: 'gevonden' };
  const inp = (n, label, type = 'text', extra = '') => `<label class="field">${label}<input class="input" type="${type}" name="${n}" value="${esc(v[n] || '')}" ${extra}></label>`;
  openModal(`${head(l ? 'Lead bewerken' : 'Nieuwe lead')}
  <form data-form="lead" ${l ? `data-id="${esc(l.id)}"` : ''} class="form-grid">
    ${inp('naam', 'Bedrijfsnaam *', 'text', 'required maxlength="80"')}
    <label class="field">Branche<select class="input" name="branche">${BRANCHES.map(b => opt(b.id, b.naam, v.branche)).join('')}</select></label>
    ${inp('plaats', 'Plaats', 'text', 'maxlength="60"')}
    <label class="field">Aanpak<select class="input" name="contact">${Object.entries(CONTACT).map(([k, n]) => opt(k, k === 'pand' ? 'Langsgaan (winkel/bedrijfspand)' : k === 'thuis' ? 'Vanuit huis (bellen/mail/DM)' : n, v.contact || 'onbekend')).join('')}</select></label>
    <label class="field">Online nu<select class="input" name="webStatus">${Object.entries(WEBSTATUS).map(([k, n]) => opt(k, n, v.webStatus)).join('')}</select></label>
    ${inp('telefoon', 'Telefoon', 'tel', 'maxlength="40"')}
    ${inp('email', 'E-mail', 'email', 'maxlength="80"')}
    ${inp('instagram', 'Instagram / Facebook', 'text', 'maxlength="80"')}
    ${inp('website', 'Huidige website', 'text', 'placeholder="https://…" maxlength="160"')}
    ${inp('adres', 'Adres', 'text', 'maxlength="120"')}
    ${inp('boekingslink', 'Link naar boekingssysteem', 'url', 'placeholder="https://…" maxlength="200"')}
    ${l ? '' : `<label class="field">Fase<select class="input" name="fase">${FASES.map(f => opt(f.id, f.naam, v.fase)).join('')}</select></label>`}
    ${inp('bron', 'Bron', 'text', 'placeholder="bijv. Google Maps, netwerk, langsgelopen" maxlength="80"')}
    ${inp('waarde', 'Geschatte waarde (€)', 'number', 'min="0" step="5"')}
    ${inp('volgendeDatum', 'Volgende stap op', 'date')}
    <label class="field full">Volgende stap<input class="input" name="volgendeActie" value="${esc(v.volgendeActie || '')}" maxlength="200" placeholder="bijv. Demo laten zien bij volgende knipbeurt"></label>
    <label class="field full">Notities<textarea class="input" name="notities" maxlength="2000">${esc(v.notities || '')}</textarea></label>
    <div class="row full" style="justify-content:flex-end"><button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn primary" type="submit">${l ? 'Opslaan' : 'Toevoegen'}</button></div>
  </form>`);
}
function submitLead(form) {
  const fd = Object.fromEntries(new FormData(form));
  if (!String(fd.naam || '').trim()) { toast('Vul een bedrijfsnaam in.', 'err'); return; }
  const id = form.dataset.id;
  if (id) {
    Store.edit('leads', id, l => {
      for (const k of ['naam', 'plaats', 'adres', 'telefoon', 'email', 'instagram', 'website', 'boekingslink', 'bron', 'notities', 'volgendeActie']) l[k] = clip(fd[k], k === 'notities' ? 2000 : 200);
      l.branche = BRANCHE_NAAM[fd.branche] ? fd.branche : l.branche;
      l.webStatus = WEBSTATUS[fd.webStatus] ? fd.webStatus : l.webStatus;
      l.contact = CONTACT[fd.contact] ? fd.contact : (l.contact || 'onbekend');
      l.volgendeDatum = isDate(fd.volgendeDatum) ? fd.volgendeDatum : '';
      l.waarde = num(fd.waarde, 0);
      l.bijgewerkt = Date.now();
    });
    toast('Lead opgeslagen.');
  } else {
    if (leadByName(fd.naam)) { toast('Er bestaat al een lead met deze naam.', 'err'); return; }
    const l = newLead(fd);
    Store.put('leads', l);
    logAct('sales', `Lead toegevoegd: ${l.naam}`, 'jij');
    ui.drawerLead = l.id;
    toast('Lead toegevoegd.');
  }
  closeModal();
}

/* ---------- Leadfinder ---------- */
function leadfinder() {
  const p = P();
  openModal(`${head('Leadfinder', 'Zoek in Google Maps naar lokale bedrijven. Kijk bij elk bedrijf of er een website is, en zet de kansrijke in Wavemarrow HQ.')}
    <label class="field">Plaats of wijk<input class="input" id="lfPlaats" value="${esc(p.werkgebied || '')}" placeholder="bijv. Middelburg" autocomplete="off"></label>
    <div id="lfLinks"></div>
    <div class="panel" style="background:var(--bg)"><h3>Zo deel je ze in</h3>
      <ul class="muted" style="margin:8px 0 0;padding-left:18px;display:grid;gap:4px"><li><strong style="color:var(--ink)">Geen website:</strong> grootste kans. Zet ze op "Geen website".</li><li><strong style="color:var(--ink)">Alleen Facebook/Instagram:</strong> ook kansrijk.</li><li><strong style="color:var(--ink)">Verouderde website:</strong> traag, niet mobiel, oude info. Tweede doelgroep.</li><li><strong style="color:var(--ink)">Goede website:</strong> sla over.</li></ul>
      <p class="small muted" style="margin-top:8px">Tip: kopieer de lijst uit Google Maps en gebruik "Lijst plakken"; je cofounder haalt de bedrijven eruit.</p></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-act="importLeads">${icon('inbox')}Lijst plakken</button><button class="btn primary" data-act="newLead">${icon('plus')}Lead toevoegen</button></div>`);
  const upd = () => {
    const plaats = ($('#lfPlaats') || {}).value || '';
    const box = $('#lfLinks');
    if (!box) return;
    box.innerHTML = `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">${BRANCHES.filter(b => b.zoek).map(b => {
      const url = 'https://www.google.com/maps/search/' + encodeURIComponent((b.zoek + ' ' + plaats).trim());
      return `<a class="btn" style="justify-content:space-between" href="${esc(url)}" target="_blank" rel="noopener">${esc(b.naam)}${icon('ext')}</a>`;
    }).join('')}</div>${plaats.trim() ? '' : '<p class="small muted" style="margin-top:6px">Vul een plaats in voor gerichtere resultaten.</p>'}`;
  };
  $('#lfPlaats').addEventListener('input', upd);
  upd();
}

/* ---------- Lijst plakken ---------- */
let importItems = [];
function importModal() {
  importItems = [];
  openModal(`${head('Lijst plakken', 'Plak bedrijven uit Google Maps, een spreadsheet of je notities. Eén bedrijf per regel werkt het best (naam, branche, plaats, telefoon).')}
    <form data-form="importParse" class="grid">
      <textarea class="input" name="tekst" id="importText" style="min-height:180px" placeholder="Kapsalon Zus, kapper, Vlissingen, 0118 123456&#10;Schildersbedrijf De Kwast, Middelburg&#10;…" required></textarea>
      <div class="row" style="justify-content:flex-end"><button class="btn primary" type="submit" id="importBtn">${AI.ok() ? icon('spark') + 'Verwerk met Claude' : 'Verwerk'}</button></div>
    </form>
    <div id="importPreview"></div>`);
}
async function submitImportParse(form) {
  const text = new FormData(form).get('tekst');
  const btn = $('#importBtn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Bezig…'; }
  try {
    const r = await parseLeads(text);
    importItems = r.items.map(x => ({
      naam: clip(x.naam, 80), branche: BRANCHE_NAAM[x.branche] ? x.branche : guessBranche(x.branche || x.naam), plaats: clip(x.plaats, 60),
      adres: clip(x.adres, 120), telefoon: clip(x.telefoon, 40), website: clip(x.website, 160), webStatus: WEBSTATUS[x.webStatus] ? x.webStatus : 'onbekend'
    }));
    renderImportPreview();
  } catch (e) {
    toast(aiErrMsg(e), 'err');
  } finally {
    const b = $('#importBtn');
    if (b) { b.disabled = false; b.innerHTML = AI.ok() ? icon('spark') + 'Verwerk met Claude' : 'Verwerk'; }
  }
}
function renderImportPreview() {
  const box = $('#importPreview');
  if (!box) return;
  if (!importItems.length) { box.innerHTML = '<p class="muted">Geen bedrijven gevonden in de tekst.</p>'; return; }
  box.innerHTML = `<form data-form="importSave" class="grid"><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Naam</th><th>Branche</th><th>Plaats</th><th>Online</th><th>Telefoon</th></tr></thead><tbody>
    ${importItems.map((x, i) => {
      const dup = !!leadByName(x.naam);
      return `<tr><td><input type="checkbox" name="i${i}" ${dup ? '' : 'checked'} aria-label="Importeer ${esc(x.naam)}"></td><td>${esc(x.naam)}${dup ? ' <span class="pill warn">bestaat al</span>' : ''}</td><td>${esc(BRANCHE_NAAM[x.branche])}</td><td>${esc(x.plaats)}</td><td>${esc(WEBSTATUS[x.webStatus])}</td><td class="mono">${esc(x.telefoon)}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="row" style="justify-content:flex-end"><button class="btn primary" type="submit">Geselecteerde toevoegen</button></div></form>`;
}
function submitImportSave(form) {
  const fd = new FormData(form);
  let n = 0;
  importItems.forEach((x, i) => {
    if (!fd.get('i' + i) || leadByName(x.naam)) return;
    Store.put('leads', newLead({ ...x, bron: 'Lijst geplakt' }));
    n++;
  });
  if (n) logAct('sales', `${n} leads geïmporteerd`, 'jij');
  toast(n ? `${n} leads toegevoegd.` : 'Niets toegevoegd.');
  closeModal();
}

/* ---------- Taak toevoegen ---------- */
function taskModal() {
  openModal(`${head('Nieuwe taak')}
  <form data-form="task" class="form-grid">
    <label class="field full">Wat moet er gebeuren? *<input class="input" name="titel" required maxlength="140"></label>
    <label class="field full">Toelichting<textarea class="input" name="detail" style="min-height:70px" maxlength="600"></textarea></label>
    <label class="field">Voor wie<select class="input" name="eigenaar" id="taskOwner"><option value="jij">Mij</option><option value="ai">Mijn cofounder</option></select></label>
    <label class="field">Soort (cofounder)<select class="input" name="type"><option value="handmatig">Gewone taak</option><option value="pitch">Pitch schrijven</option><option value="demo">Demo-site bouwen</option><option value="post">Content schrijven</option><option value="advies">Advies / memo</option></select></label>
    <label class="field">Afdeling<select class="input" name="afdeling">${Object.entries(AFDELINGEN).map(([k, a]) => opt(k, a.naam, 'sales')).join('')}</select></label>
    <label class="field">Lead<select class="input" name="leadId"><option value="">Geen</option>${leads().sort((a, b) => a.naam.localeCompare(b.naam)).map(l => opt(l.id, l.naam, '')).join('')}</select></label>
    <label class="field">Deadline<input class="input" type="date" name="due"></label>
    <div class="row full" style="justify-content:flex-end"><button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn primary" type="submit">Toevoegen</button></div>
  </form>`);
}
function submitTask(form) {
  const fd = Object.fromEntries(new FormData(form));
  if (!String(fd.titel || '').trim()) return;
  const t = newTask({ ...fd, leadId: fd.leadId || null, bron: 'handmatig' });
  if (t.eigenaar === 'ai' && (t.type === 'pitch' || t.type === 'demo') && !t.leadId) { toast('Kies een lead voor een pitch of demo.', 'err'); return; }
  if (t.eigenaar === 'ai' && t.type === 'handmatig') { t.eigenaar = 'jij'; toast('Gewone taken komen bij jou te staan; je cofounder doet pitches, demo\'s, content en advies.'); }
  Store.put('tasks', t);
  closeModal();
}

/* ---------- Demo-site ---------- */
let siteCtl = null;
function siteModal(leadId) {
  const l = leadById(leadId);
  const v = l ? siteInputFromLead(l) : { naam: '', branche: 'kapper', stijl: 'licht' };
  const inp = (n, label, type = 'text', extra = '') => `<label class="field">${label}<input class="input" type="${type}" name="${n}" value="${esc(v[n] || '')}" ${extra}></label>`;
  openModal(`${head('Nieuwe demo-site', 'Claude Code bouwt de demo in je repo en opent een pull request. Na het mergen staat hij live op een eigen link, die je naar de ondernemer kunt sturen.')}
  <form data-form="site" class="form-grid" id="siteForm">
    <label class="field full">Voor lead<select class="input" name="leadId" data-change="siteLead"><option value="">Geen (losse demo)</option>${leads().sort((a, b) => a.naam.localeCompare(b.naam)).map(x => opt(x.id, x.naam, leadId || '')).join('')}</select></label>
    ${inp('naam', 'Bedrijfsnaam *', 'text', 'required maxlength="80"')}
    <label class="field">Branche<select class="input" name="branche">${BRANCHES.map(b => opt(b.id, b.naam, v.branche)).join('')}</select></label>
    ${inp('plaats', 'Plaats', 'text', 'maxlength="60"')}
    ${inp('telefoon', 'Telefoon', 'tel', 'maxlength="40"')}
    ${inp('email', 'E-mail', 'email', 'maxlength="80"')}
    ${inp('adres', 'Adres', 'text', 'maxlength="120"')}
    <label class="field full">Link naar boekingssysteem (alle afspraakknoppen gaan hierheen)<input class="input" type="url" name="boekingslink" value="${esc(v.boekingslink || '')}" placeholder="https://…" maxlength="200"></label>
    <label class="field full">Diensten (optioneel, één per regel)<textarea class="input" name="diensten" style="min-height:64px" maxlength="600" placeholder="Knippen&#10;Kleuren&#10;Baard trimmen"></textarea></label>
    <div class="field full">Stijl<div class="style-pick">${[['licht', 'Licht en vriendelijk', 'Aa'], ['donker', 'Donker en strak', 'Aa'], ['fel', 'Fel en opvallend', 'Aa']].map(([k, n, s]) => `<label><input type="radio" name="stijl" value="${k}" ${v.stijl === k ? 'checked' : ''}><span class="swatch sw-${k}">${s}</span>${n}</label>`).join('')}</div></div>
    <label class="field full">Extra wensen voor Claude (optioneel)<textarea class="input" name="extra" style="min-height:56px" maxlength="500" placeholder="bijv. nadruk op walk-in, ook herenkapsels, stoere uitstraling"></textarea></label>
    <div class="full" id="siteProgress"></div>
    <div class="row full" style="justify-content:flex-end" id="siteButtons"><button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn" type="submit" name="bouw" value="schets" title="${AI.ok() ? 'Claude schetst de site hier in HQ, zonder repo of link' : 'Sjabloon per branche, zonder AI'}">${AI.ok() ? 'Snelle schets in HQ' : 'Sjabloon in HQ'}</button><button class="btn primary" type="submit" name="bouw" value="code">${icon('spark')}Bouw met Claude Code</button></div>
  </form>`, { onClose: () => { if (siteCtl) siteCtl.abort(); } });
}
function fillSiteFromLead(sel) {
  const l = leadById(sel.value);
  const form = $('#siteForm');
  if (!l || !form) return;
  const v = siteInputFromLead(l);
  for (const k of ['naam', 'plaats', 'telefoon', 'email', 'adres', 'boekingslink']) if (form.elements[k]) form.elements[k].value = v[k] || '';
  if (form.elements.branche) form.elements.branche.value = v.branche;
}
async function submitSite(form, ev) {
  if (siteCtl) return;
  const fd = Object.fromEntries(new FormData(form));
  if (!String(fd.naam || '').trim()) { toast('Vul een bedrijfsnaam in.', 'err'); return; }
  const input = { naam: fd.naam, branche: fd.branche, plaats: fd.plaats, telefoon: fd.telefoon, email: fd.email, adres: fd.adres, boekingslink: fd.boekingslink, diensten: fd.diensten, stijl: fd.stijl || 'licht', extra: fd.extra || '' };
  const bouw = ev && ev.submitter && ev.submitter.value === 'schets' ? 'schets' : 'code';
  if (bouw === 'code') {
    const l = leadById(fd.leadId);
    if (l) { input.website = l.website; input.instagram = l.instagram; input.notities = l.notities; }
    const old = l && l.siteId ? Store.get('sites', l.siteId) : null;
    if (old && old.bouw === 'code' && old.status === 'wacht') Store.del('sites', old.id);
    const site = prepareCodeSite(input, fd.leadId || null);
    closeModal();
    previewSite(site.id);
    return;
  }
  siteCtl = new AbortController();
  const prog = $('#siteProgress');
  const btns = $('#siteButtons');
  if (btns) btns.innerHTML = `<button class="btn" type="button" data-act="stopSite">${icon('stop')}Stop</button>`;
  if (prog) prog.innerHTML = `<div class="briefing" style="margin:0"><div class="eyebrow">Studio</div><span id="siteStatus"><span class="spinner"></span> ${AI.ok() ? 'Claude denkt na over het ontwerp…' : 'Sjabloon invullen…'}</span></div>`;
  try {
    const site = await runSite(input, fd.leadId || null, {
      signal: siteCtl.signal,
      onText: ({ text }) => { const s = $('#siteStatus'); if (s) s.textContent = `Claude schrijft de site… ${Math.round(text.length / 1000)}k tekens`; }
    });
    siteCtl = null;
    closeModal();
    toast('Demo-site klaar.');
    previewSite(site.id);
  } catch (e) {
    siteCtl = null;
    if (e && e.code === 'cancelled') { closeModal(); toast('Gestopt.'); return; }
    toast(aiErrMsg(e), 'err');
    if (btns && document.body.contains(btns)) btns.innerHTML = `<button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn primary" type="submit">Opnieuw proberen</button>`;
    if (prog && document.body.contains(prog)) prog.innerHTML = '';
  }
}
function codeSitePanel(s) {
  return `<ol class="muted" style="margin:0;padding-left:20px;display:grid;gap:4px">
      <li>Klik op <strong style="color:var(--ink)">Start in Claude Code</strong>. De opdracht staat al klaar, met deze repo geselecteerd. Druk daar op verzenden.</li>
      <li>Claude Code zoekt het bedrijf op, bouwt de site in <code>demos/${esc(s.slug)}/</code> en opent een pull request.</li>
      <li>Bekijk en merge de pull request. Een minuut later staat de demo live.</li>
      <li>Klik hier op <strong style="color:var(--ink)">Hij staat live</strong>.</li></ol>
    <div class="row" style="gap:6px"><a class="btn primary" href="${esc(codeLink(s.prompt))}" target="_blank" rel="noopener">${icon('spark')}Start in Claude Code</a><button class="btn" data-act="copyCodePrompt" data-id="${esc(s.id)}">${icon('copy')}Kopieer opdracht</button><button class="btn" data-act="siteLive" data-id="${esc(s.id)}">${icon('check')}Hij staat live</button></div>
    <details><summary class="small muted" style="cursor:pointer">Opdracht bekijken</summary><div class="draft-body" style="border:1px solid var(--line);border-radius:8px;margin-top:8px">${esc(s.prompt)}</div></details>
    <p class="small muted" style="margin:0">Komt live op <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a></p>`;
}
function previewSite(id) {
  const s = Store.get('sites', id);
  if (!s) return;
  const l = leadById(s.leadId);
  const pitchBtn = l && !l.pitch ? `<button class="btn sm ai" data-act="leadPitch" data-id="${esc(l.id)}">${icon('spark')}Pitch erbij</button>` : '';
  const bron = s.bouw === 'code' ? 'gebouwd met Claude Code' : s.bron === 'ai' ? 'schets door Claude' : 'sjabloon';
  const sub = `${esc(BRANCHE_NAAM[s.branche] || '')} · ${bron}${l ? ' · lead ' + esc(l.naam) : ''}`;
  if (s.bouw === 'code' && s.status !== 'klaar') {
    openModal(`${head(esc(s.naam), sub + ' · wacht op Claude Code')}<div class="grid" style="gap:12px">${codeSitePanel(s)}</div>`);
    return;
  }
  const knoppen = s.bouw === 'code'
    ? `<a class="btn sm" href="${esc(s.url)}" target="_blank" rel="noopener">${icon('ext')}Open live</a><button class="btn sm" data-act="copySiteLink" data-id="${esc(s.id)}">${icon('copy')}Kopieer link</button>`
    : `<button class="btn sm" data-act="downloadSite" data-id="${esc(s.id)}">${icon('download')}Download .html</button><button class="btn sm" data-act="copySite" data-id="${esc(s.id)}">${icon('copy')}Kopieer HTML</button>`;
  const frame = s.bouw === 'code'
    ? `<iframe class="preview-frame" title="Demo-site ${esc(s.naam)}" sandbox="allow-scripts" src="${esc(s.url)}"></iframe>`
    : `<iframe class="preview-frame" title="Demo-site ${esc(s.naam)}" sandbox="" srcdoc="${esc(s.html)}"></iframe>`;
  openModal(`${head(esc(s.naam), sub)}
    <div class="row" style="justify-content:space-between">
      <div class="device-toggle" role="group" aria-label="Weergave"><button data-act="device" data-d="desktop" aria-pressed="${ui.device === 'desktop'}">Computer</button><button data-act="device" data-d="mobile" aria-pressed="${ui.device === 'mobile'}">Telefoon</button></div>
      <div class="row" style="gap:6px">${knoppen}${pitchBtn}</div>
    </div>
    <div class="frame-wrap ${ui.device === 'mobile' ? 'mobile' : ''}" id="frameWrap">${frame}</div>${s.bouw === 'code' ? '<p class="small muted" style="margin:0">Blijft het voorbeeld leeg? Dan laat deze omgeving geen externe pagina\'s zien. Gebruik Open live.</p>' : ''}`, { wide: true });
}

/* ---------- Offerte ---------- */
/* Teksten voor een offerte in het Nederlands of Engels */
function quoteIntro(l, taal) {
  if (!l) return '';
  const wie = l.contactpersoon || l.naam;
  return taal === 'en'
    ? `Dear ${wie},\n\nThank you for the pleasant conversation. As discussed, here is my quote for a new website.`
    : `Beste ${wie},\n\nBedankt voor het fijne gesprek. Zoals besproken stuur ik je hierbij een offerte voor een nieuwe website.`;
}
function pakketRegel(k, taal) {
  if (taal === 'en') {
    const e = PAKKET_EN[k.id];
    return e ? `Website, ${e.naam} package: ${e.omschrijving}` : `Website, ${k.naam} package: ${k.omschrijving}`;
  }
  return `Website, pakket ${k.naam}: ${k.omschrijving}`;
}
function quoteFormTaal() { const f = $('#quoteForm'); return f && f.elements.taal ? f.elements.taal.value : 'nl'; }

function quoteModal(leadId) {
  const p = P();
  const l = leadById(leadId);
  const pk = p.pakketten[l && l.waarde >= 1500 ? 2 : l && l.waarde >= 900 ? 1 : 0] || p.pakketten[0];
  const taal = l && l.taal === 'en' ? 'en' : 'nl';
  const intro = quoteIntro(l, taal);
  openModal(`${head('Nieuwe offerte', 'Kies een pakket als basis en pas regels aan. Bedragen ' + (p.btwStatus === 'kor' ? 'zonder btw (KOR).' : 'exclusief btw.'))}
  <form data-form="quote" class="grid" id="quoteForm">
    <div class="form-grid">
      <label class="field">Lead<select class="input" name="leadId" data-change="quoteLead"><option value="">Geen</option>${leads().sort((a, b) => a.naam.localeCompare(b.naam)).map(x => opt(x.id, x.naam, leadId || '')).join('')}</select></label>
      <label class="field">Klantnaam *<input class="input" name="klant" required maxlength="100" value="${esc(l ? l.naam : '')}"></label>
      <label class="field">Pakket<select class="input" name="pakket" data-change="quotePakket">${p.pakketten.map((k, i) => opt(i, `${k.naam} · ${eur(k.prijs)}`, p.pakketten.indexOf(pk))).join('')}</select></label>
      <label class="field">Geldig (dagen)<input class="input" type="number" name="geldig" min="7" max="120" value="30"></label>
      <label class="field">Taal van de offerte<select class="input" name="taal" data-change="quoteTaal">${opt('nl', 'Nederlands (wavemarrow.nl)', taal)}${opt('en', 'English (wavemarrow.com)', taal)}</select></label>
    </div>
    <label class="field">Aanhef / introductie<textarea class="input" name="intro" style="min-height:80px" maxlength="1200">${esc(intro)}</textarea></label>
    <div><p class="eyebrow" style="margin-bottom:6px">Regels</p><div id="quoteRows" class="grid" style="gap:8px"></div><button class="btn sm" type="button" data-act="addQuoteRow" style="margin-top:8px">${icon('plus')}Regel</button></div>
    <div class="form-grid">
      <label class="check"><input type="checkbox" name="metOnderhoud" checked> Onderhoud en hosting aanbieden</label>
      <label class="field">Bedrag per maand (€)<input class="input" type="number" name="onderhoud" min="0" step="1" value="${esc(p.onderhoud)}"></label>
    </div>
    <label class="field">Extra opmerking (optioneel)<textarea class="input" name="notitie" style="min-height:56px" maxlength="800"></textarea></label>
    <div class="row" style="justify-content:space-between"><span class="small muted" id="quoteSum"></span><div class="row"><button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn primary" type="submit">Offerte opslaan</button></div></div>
  </form>`);
  setQuoteRows([{ omschrijving: pakketRegel(pk, taal), bedrag: pk.prijs }]);
}
function quoteRowHtml(r) {
  return `<div class="qrow" style="display:grid;grid-template-columns:minmax(0,1fr) 120px 32px;gap:8px;align-items:start"><textarea class="input" name="r_oms" style="min-height:40px" maxlength="400" aria-label="Omschrijving">${esc(r.omschrijving)}</textarea><input class="input num" type="number" name="r_bedrag" step="1" value="${esc(r.bedrag)}" aria-label="Bedrag in euro" data-live="quoteSum"><button class="icon-btn" type="button" data-act="delQuoteRow" aria-label="Regel verwijderen">${icon('trash')}</button></div>`;
}
function setQuoteRows(rows) { const box = $('#quoteRows'); if (!box) return; box.innerHTML = rows.map(quoteRowHtml).join(''); updateQuoteSum(); }
function updateQuoteSum() {
  const s = $$('#quoteRows input[name=r_bedrag]').reduce((a, i) => a + num(i.value), 0);
  const el = $('#quoteSum'); if (el) el.textContent = 'Totaal: ' + eur2(s);
}
function submitQuote(form) {
  const fd = new FormData(form);
  const klant = String(fd.get('klant') || '').trim();
  if (!klant) { toast('Vul een klantnaam in.', 'err'); return; }
  const oms = fd.getAll('r_oms'), bed = fd.getAll('r_bedrag');
  const regels = oms.map((o, i) => ({ omschrijving: clip(o, 400), bedrag: num(bed[i]) })).filter(r => r.omschrijving || r.bedrag);
  if (!regels.length) { toast('Voeg minstens één regel toe.', 'err'); return; }
  const datum = today();
  const leadId = fd.get('leadId') && leadById(fd.get('leadId')) ? fd.get('leadId') : null;
  const q = {
    id: uid('q'), nummer: quoteNumber(), leadId, klant: clip(klant, 100), regels,
    onderhoud: fd.get('metOnderhoud') ? num(fd.get('onderhoud')) : 0,
    intro: clip(fd.get('intro'), 1200), notitie: clip(fd.get('notitie'), 800),
    datum, geldigTot: addDays(datum, Math.max(7, Math.min(120, num(fd.get('geldig'), 30)))),
    taal: fd.get('taal') === 'en' ? 'en' : 'nl',
    status: 'concept', aangemaakt: Date.now()
  };
  Store.put('quotes', q);
  logAct('financien', `Offerte ${q.nummer} gemaakt voor ${q.klant} (${eur(quoteTotal(q))})`, 'jij');
  closeModal();
  viewQuote(q.id);
}
function setQuoteStatus(id, status) {
  const q = Store.get('quotes', id);
  if (!q || q.status === status) return;
  Store.edit('quotes', id, x => { x.status = status; if (status === 'akkoord') x.akkoordOp = x.akkoordOp || today(); if (status !== 'akkoord') x.akkoordOp = null; });
  logAct('financien', `Offerte ${q.nummer} → ${status}`, 'jij');
  const l = leadById(q.leadId);
  if (l) {
    if (status === 'akkoord' && l.fase !== 'klant') setFase(l.id, 'klant');
    else if (status === 'verstuurd' && ['gevonden', 'benaderd', 'gesprek'].includes(l.fase)) setFase(l.id, 'offerte');
    else if (status === 'afgewezen' && ACTIEF.includes(l.fase)) setFase(l.id, 'afgewezen');
  }
  if (status === 'akkoord') toast('Gefeliciteerd met de opdracht!');
}
function viewQuote(id) {
  const q = Store.get('quotes', id);
  if (!q) return;
  openModal(`${head('Offerte ' + esc(q.nummer), esc(q.klant) + ' · ' + esc(eur(quoteTotal(q))))}
    <div class="row" style="justify-content:space-between">
      <label class="field" style="flex-direction:row;display:flex;align-items:center;gap:8px">Status <select class="input" style="width:auto" data-change="quoteStatusModal" data-id="${esc(q.id)}">${['concept', 'verstuurd', 'akkoord', 'afgewezen'].map(s => opt(s, s[0].toUpperCase() + s.slice(1), q.status)).join('')}</select></label>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="copyQuote" data-id="${esc(q.id)}">${icon('copy')}Kopieer als tekst</button><button class="btn sm" data-act="downloadQuote" data-id="${esc(q.id)}">${icon('download')}Download .html</button>
      ${ui.confirmDel === q.id ? `<button class="btn sm danger" data-act="delQuote" data-id="${esc(q.id)}">Zeker verwijderen?</button>` : `<button class="icon-btn" data-act="askDelQuote" data-id="${esc(q.id)}" aria-label="Verwijder offerte">${icon('trash')}</button>`}</div>
    </div>
    ${quoteOnlineHtml(q)}
    ${quoteDocHtml(q)}`, { wide: true });
}

/* ---------- Post bewerken ---------- */
function postModal(id) {
  const p = id ? Store.get('posts', id) : { kanaal: 'instagram', thema: '', tekst: '' };
  openModal(`${head(id ? 'Post bewerken' : 'Nieuwe post')}
  <form data-form="post" ${id ? `data-id="${esc(id)}"` : ''} class="form-grid">
    <label class="field">Kanaal<select class="input" name="kanaal">${Object.entries(KANALEN).map(([k, n]) => opt(k, n, p.kanaal)).join('')}</select></label>
    <label class="field">Thema<input class="input" name="thema" value="${esc(p.thema)}" maxlength="60" required></label>
    <label class="field full">Tekst<textarea class="input" name="tekst" style="min-height:220px" maxlength="2200" required>${esc(p.tekst)}</textarea></label>
    <div class="row full" style="justify-content:flex-end"><button class="btn" type="button" data-act="closeModal">Annuleer</button><button class="btn primary" type="submit">Opslaan</button></div>
  </form>`);
}

/* ================================================================== */
/* Klik-, formulier- en invoerafhandeling                              */
/* ================================================================== */
const actions = {
  installStarter: () => installStarter(),
  fetchSite: () => fetchSiteAanvragen(),
  toggleMore: () => { ui.more = !ui.more; scheduleRender(); },
  closeMore: () => { ui.more = false; scheduleRender(); },
  askReview: el => { const l = leadById(el.dataset.id); if (l) { copyText(reviewText(l), 'Reviewverzoek'); logAct('sales', `Reviewverzoek gekopieerd voor ${l.naam}`, 'jij'); } },
  quoteOnline: el => publishQuoteOnline(el.dataset.id),
  quoteWithdraw: el => withdrawQuoteOnline(el.dataset.id),
  quoteCopyLink: el => { const q = Store.get('quotes', el.dataset.id); if (q && q.token) copyText(akkoordLink(q), 'Akkoordlink'); },
  quoteCheck: async el => { await fetchSiteAanvragen(); viewQuote(el.dataset.id); },
  startEmpty: () => { Store.put('meta', clone(DEFAULT_PROFILE)); Store.put('meta', { ...planState(), done: { ...planState().done, domein: true } }); toast('Leeg begonnen. Vul je gegevens in bij Instellingen.'); location.hash = 'instellingen'; },
  startRun: () => startWerkdag(),
  stopRun: () => { if (run.ctl) run.ctl.abort(); },
  toggleTask: el => { const t = Store.get('tasks', el.dataset.id); if (t) completeTask(t.id, t.status !== 'klaar'); },
  runTask: el => executeTask(el.dataset.id),
  delTask: el => Store.del('tasks', el.dataset.id),
  expand: el => { ui.expanded[el.dataset.id] = !ui.expanded[el.dataset.id]; scheduleRender(); },
  newTask: () => taskModal(),
  openLead: el => { ui.drawerLead = el.dataset.id; const ol = leadById(el.dataset.id); ui.drawerTab = ol && ol.contact === 'thuis' ? 'email' : 'bezoek'; ui.confirmDel = ''; closeModal(); renderDrawer(); const d = $('.drawer'); if (d) d.focus(); },
  closeDrawer: () => { ui.drawerLead = null; ui.confirmDel = ''; renderDrawer(); },
  leadContact: el => { ui.leadContact = el.dataset.k; scheduleRender(); },
  drawerTab: el => { ui.drawerTab = el.dataset.tab; renderDrawer(); },
  setFase: el => setFase(el.dataset.id, el.dataset.fase),
  advanceLead: el => setFase(el.dataset.id, el.dataset.fase),
  editLead: el => leadForm(leadById(el.dataset.id)),
  newLead: () => leadForm(null),
  leadfinder: () => leadfinder(),
  importLeads: () => importModal(),
  leadPitch: async el => {
    const id = el.dataset.id;
    if (busy['pitch:' + id]) return;
    setBusy('pitch:' + id, true);
    try { await runPitch(id); ui.drawerTab = leadById(id) && leadById(id).contact === 'thuis' ? 'email' : 'bezoek'; toast('Pitch klaar.'); } catch (e) { toast(aiErrMsg(e), 'err'); } finally { setBusy('pitch:' + id, false); }
  },
  copyPitch: el => {
    const l = leadById(el.dataset.id);
    if (!l || !l.pitch) return;
    const t = ui.drawerTab === 'dm' ? l.pitch.dm : ui.drawerTab === 'email' ? `Onderwerp: ${l.pitch.onderwerp}\n\n${l.pitch.email}` : l.pitch.bezoek;
    copyText(t, 'Pitch');
  },
  askDel: el => { ui.confirmDel = el.dataset.id; scheduleRender(); },
  cancelDel: () => { ui.confirmDel = ''; scheduleRender(); },
  delLead: el => {
    const id = el.dataset.id;
    const l = leadById(id);
    if (!l) return;
    for (const t of tasks().filter(t => t.leadId === id && t.status !== 'klaar')) Store.del('tasks', t.id);
    Store.del('leads', id);
    logAct('sales', `Lead verwijderd: ${l.naam}`, 'jij');
    ui.drawerLead = null; ui.confirmDel = '';
    renderDrawer();
  },
  newSite: el => siteModal(el.dataset.lead || null),
  stopSite: () => { if (siteCtl) siteCtl.abort(); },
  previewSite: el => previewSite(el.dataset.id),
  device: el => { ui.device = el.dataset.d; const w = $('#frameWrap'); if (w) w.classList.toggle('mobile', ui.device === 'mobile'); $$('.device-toggle button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.d === ui.device))); },
  downloadSite: el => { const s = Store.get('sites', el.dataset.id); if (s) saveFile(`demo-${slug(s.naam)}.html`, s.html); },
  copySite: el => { const s = Store.get('sites', el.dataset.id); if (s) copyText(s.html, 'HTML'); },
  copyCodePrompt: el => { const s = Store.get('sites', el.dataset.id); if (s && s.prompt) copyText(s.prompt, 'Opdracht'); },
  copySiteLink: el => { const s = Store.get('sites', el.dataset.id); if (s && s.url) copyText(s.url, 'Link'); },
  siteLive: el => {
    const s = Store.get('sites', el.dataset.id);
    if (!s) return;
    Store.edit('sites', s.id, x => { x.status = 'klaar'; x.live = Date.now(); });
    logAct('studio', `Demo-site live voor ${s.naam}`, 'jij');
    toast('Demo staat live.');
    previewSite(s.id);
  },
  delSite: el => {
    const id = el.dataset.id;
    const s = Store.get('sites', id);
    if (!s) return;
    if (s.leadId && leadById(s.leadId) && leadById(s.leadId).siteId === id) Store.edit('leads', s.leadId, l => { delete l.siteId; });
    Store.del('sites', id);
    ui.confirmDel = '';
  },
  genPosts: async () => {
    if (busy.posts) return;
    setBusy('posts', true);
    try { const items = await runPosts(3); toast(crewSamenvatting(items)); ui.postFilter = 'alle'; } catch (e) { toast(aiErrMsg(e), 'err'); } finally { setBusy('posts', false); }
  },
  newPost: () => postModal(null),
  maakBeeld: el => maakBeeld(el.dataset.id),
  toonBeeld: el => beeldModal(el.dataset.id),
  beeldPng: el => beeldPng(el.dataset.id, Number(el.dataset.i)),
  beeldZip: el => beeldZip(el.dataset.id),
  maakVideo: el => maakVideo(el.dataset.id),
  videoOpslaan: el => { const p = Store.get('posts', el.dataset.id); if (p && speler.blob) return saveFile(`${beeldNaam(p)}.${/mp4/.test(speler.blob.type) ? 'mp4' : 'webm'}`, speler.blob); },
  editPost: el => postModal(el.dataset.id),
  copyPost: el => { const p = Store.get('posts', el.dataset.id); if (p) copyText(p.tekst, 'Post'); },
  delPost: el => Store.del('posts', el.dataset.id),
  postFilter: el => { ui.postFilter = el.dataset.f; scheduleRender(); },
  newQuote: el => quoteModal(el.dataset.lead || null),
  addQuoteRow: () => { const box = $('#quoteRows'); if (box) { box.insertAdjacentHTML('beforeend', quoteRowHtml({ omschrijving: '', bedrag: 0 })); updateQuoteSum(); } },
  delQuoteRow: el => { const r = el.closest('.qrow'); if (r) r.remove(); updateQuoteSum(); },
  viewQuote: el => { ui.confirmDel = ''; viewQuote(el.dataset.id); },
  copyQuote: el => { const q = Store.get('quotes', el.dataset.id); if (q) copyText(quoteText(q), 'Offerte'); },
  downloadQuote: el => { const q = Store.get('quotes', el.dataset.id); if (q) saveFile(`offerte-${q.nummer}.html`, quoteFileHtml(q)); },
  askDelQuote: el => { ui.confirmDel = el.dataset.id; viewQuote(el.dataset.id); },
  delQuote: el => { Store.del('quotes', el.dataset.id); ui.confirmDel = ''; closeModal(); toast('Offerte verwijderd.'); },
  toggleMs: el => {
    const st = clone(planState());
    st.done = st.done || {};
    st.done[el.dataset.id] = !st.done[el.dataset.id];
    Store.put('meta', st);
    if (st.done[el.dataset.id]) {
      const ms = PLAN.flatMap(f => f.mijlpalen).find(m => m.id === el.dataset.id);
      if (ms) logAct('ceo', 'Mijlpaal behaald: ' + ms.titel, 'jij');
    }
  },
  suggest: el => { const s = SUGGESTIES[Number(el.dataset.i)]; if (s) sendChat(s); },
  stopChat: () => { if (chat.ctl) chat.ctl.abort(); },
  clearChat: () => { saveChat([]); },
  removeKey: () => { lsDel(KEY_LS); AI.blocked = ''; AI.refreshKeyMode(); toast('Sleutel verwijderd.'); scheduleRender(); },
  exportData: () => saveFile(`wavemarrow-hq-backup-${today()}.json`, Store.exportJson()),
  copyData: () => copyText(Store.exportJson(), 'Back-up'),
  resetAll: () => {
    for (const c of COLLS) for (const id of Object.keys(Store.data[c])) Store.del(c, id);
    ui.confirmDel = ''; ui.drawerLead = null; run.steps = [];
    toast('Alles gewist.');
  },
  closeModal: () => closeModal()
};
const slug = s => String(s || 'site').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site';

const forms = {
  chat: form => { const v = form.elements.tekst.value; sendChat(v); },
  lead: form => submitLead(form),
  leadNote: form => {
    const v = String(form.elements.tekst.value || '').trim();
    if (!v) return;
    addLeadNote(form.dataset.id, v);
    form.elements.tekst.value = '';
    form.elements.tekst.blur();
    toast('Notitie toegevoegd.');
  },
  importParse: form => submitImportParse(form),
  importSave: form => submitImportSave(form),
  task: form => submitTask(form),
  site: (form, ev) => submitSite(form, ev),
  quote: form => submitQuote(form),
  post: form => {
    const fd = Object.fromEntries(new FormData(form));
    const id = form.dataset.id;
    if (id) Store.edit('posts', id, p => { p.kanaal = KANALEN[fd.kanaal] ? fd.kanaal : p.kanaal; p.thema = clip(fd.thema, 60); const t = clip(fd.tekst, 2200); if (t !== p.tekst) delete p.check, delete p.beeld; p.tekst = t; }); // zelf aangepast: de oude controle geldt niet meer
    else Store.put('posts', { id: uid('p'), kanaal: KANALEN[fd.kanaal] ? fd.kanaal : 'instagram', thema: clip(fd.thema, 60), tekst: clip(fd.tekst, 2200), status: 'idee', bron: 'jij', aangemaakt: Date.now() });
    closeModal();
  },
  memo: async form => {
    if (busy.memo) return;
    const vraag = String(form.elements.vraag.value || '').trim();
    form.elements.vraag.blur();
    ui.memoStream = '';
    setBusy('memo', true);
    try {
      const r = await genAdvies(vraag, { onText: ({ text }) => { ui.memoStream = text; const el = $('#memoStream'); if (el) el.textContent = text; } });
      Store.put('meta', { id: 'memo', tekst: (vraag ? 'Vraag: ' + vraag + '\n\n' : '') + r.tekst, datum: today(), bron: r.bron });
      logAct('ceo', vraag ? 'Memo geschreven over: ' + clip(vraag, 80) : 'Strategisch memo geschreven');
    } catch (e) { if (!(e && e.code === 'cancelled')) toast(aiErrMsg(e), 'err'); } finally { ui.memoStream = ''; setBusy('memo', false); }
  },
  profile: form => {
    const fd = Object.fromEntries(new FormData(form));
    const p = P();
    const pk = p.pakketten.map((k, i) => ({ id: k.id, naam: clip(fd['pk_naam_' + i] || k.naam, 30), prijs: Math.max(0, num(fd['pk_prijs_' + i], k.prijs)), omschrijving: clip(fd['pk_oms_' + i] ?? k.omschrijving, 300) }));
    const next = {
      ...p,
      bedrijf: clip(fd.bedrijf, 60) || p.bedrijf, slogan: clip(fd.slogan, 80), eigenaar: clip(fd.eigenaar, 40) || p.eigenaar, achternaam: clip(fd.achternaam, 60),
      telefoon: clip(fd.telefoon, 30), email: clip(fd.email, 80), domein: clip(fd.domein, 80), kvk: clip(fd.kvk, 12), werkgebied: clip(fd.werkgebied, 80), adres: clip(fd.adres, 120), btwnummer: clip(fd.btwnummer, 20), reviewLink: safeUrl(fd.reviewLink) || p.reviewLink,
      btwStatus: fd.btwStatus === 'kor' ? 'kor' : 'excl', propositie: clip(fd.propositie, 600), doelgroep: clip(fd.doelgroep, 400),
      weekdoel: Math.max(1, Math.round(num(fd.weekdoel, p.weekdoel))), doelPerMaand: Math.max(1, Math.round(num(fd.doelPerMaand, p.doelPerMaand))),
      conversie: Math.min(100, Math.max(1, num(fd.conversie, p.conversie))), autonomie: fd.autonomie === 'voorstellen' ? 'voorstellen' : 'uitvoeren',
      onderhoud: Math.max(0, num(fd.onderhoud, p.onderhoud)), voorwaarden: clip(fd.voorwaarden, 1000), pakketten: pk, id: 'profile'
    };
    ui.drafts.profile = null;
    ui.calc = null;
    document.activeElement && document.activeElement.blur();
    Store.put('meta', next);
    toast('Instellingen opgeslagen.');
  },
  apiKey: form => {
    const key = String(form.elements.key.value || '').trim();
    const model = String(form.elements.model.value || '').trim();
    if (key) lsSet(KEY_LS, key);
    if (model) lsSet(MODEL_LS, model);
    form.elements.key.value = '';
    form.elements.key.blur();
    AI.blocked = '';
    AI.refreshKeyMode();
    toast(key ? 'Sleutel opgeslagen in deze browser.' : 'Opgeslagen.');
    scheduleRender();
  }
};

const lives = {
  leadQ: el => { ui.leadQ = el.value; scheduleRender(); },
  chatDraft: el => { chat.draft = el.value; },
  calc: el => { const c = calcState(); const v = num(el.value, NaN); if (Number.isFinite(v) && v >= 0) { c[el.dataset.k] = el.dataset.k === 'conversie' || el.dataset.k === 'sites' ? Math.max(1, v) : v; scheduleRender(); } },
  quoteSum: () => updateQuoteSum()
};

const changes = {
  beeldTekst: el => beeldTekst(el),
  postStatus: el => Store.edit('posts', el.dataset.id, p => { p.status = el.value; }),
  quoteStatus: el => setQuoteStatus(el.dataset.id, el.value),
  quoteStatusModal: el => { setQuoteStatus(el.dataset.id, el.value); viewQuote(el.dataset.id); },
  siteLead: el => fillSiteFromLead(el),
  quoteLead: el => {
    const l = leadById(el.value); const f = $('#quoteForm'); if (!l || !f) return;
    f.elements.klant.value = l.naam;
    if (l.taal === 'en' && f.elements.taal.value !== 'en') { f.elements.taal.value = 'en'; changes.quoteTaal(f.elements.taal); }
    if (!f.elements.intro.value) f.elements.intro.value = quoteIntro(l, f.elements.taal.value);
  },
  quotePakket: el => { const p = P(); const k = p.pakketten[Number(el.value)]; if (!k) return; const txt = pakketRegel(k, quoteFormTaal()); const first = $('#quoteRows .qrow'); if (first) { first.querySelector('textarea').value = txt; first.querySelector('input').value = k.prijs; } else setQuoteRows([{ omschrijving: txt, bedrag: k.prijs }]); updateQuoteSum(); },
  quoteTaal: el => {
    // Vertaal wat nog standaardtekst is; eigen tekst laat ik staan.
    const f = $('#quoteForm'); if (!f) return;
    const nieuw = el.value === 'en' ? 'en' : 'nl', oud = nieuw === 'en' ? 'nl' : 'en';
    const l = leadById(f.elements.leadId.value);
    if (!f.elements.intro.value || f.elements.intro.value === quoteIntro(l, oud)) f.elements.intro.value = quoteIntro(l, nieuw);
    const k = P().pakketten[Number(f.elements.pakket.value)];
    const first = $('#quoteRows .qrow textarea');
    if (k && first && first.value === pakketRegel(k, oud)) first.value = pakketRegel(k, nieuw);
  },
  importFile: async el => {
    const file = el.files && el.files[0];
    el.value = '';
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      const data = j && j.data;
      if (!data || typeof data !== 'object') throw new Error('Geen Wavemarrow HQ-back-up');
      let n = 0;
      for (const c of COLLS) {
        if (!data[c] || typeof data[c] !== 'object') continue;
        for (const [id, obj] of Object.entries(data[c])) {
          if (!obj || typeof obj !== 'object' || !/^[A-Za-z0-9_.~:@+-]{1,120}$/.test(id) || id === '.' || id === '..') continue;
          Store.put(c, { ...obj, id });
          n++;
        }
      }
      toast(`Back-up teruggezet: ${n} onderdelen.`);
    } catch (e) {
      toast('Dit bestand kon niet worden gelezen als Wavemarrow HQ-back-up.', 'err');
    }
  }
};

/* ================================================================== */
/* Opstarten                                                           */
/* ================================================================== */
function onRoute() {
  const h = (location.hash || '').replace('#', '');
  ui.view = VIEWS.some(v => v.id === h) ? h : 'vandaag';
  ui.confirmDel = '';
  ui.more = false;
  if (ui.drawerLead) { ui.drawerLead = null; renderDrawer(); }
  if (modalOpen()) closeModal();
  scheduleRender();
  const main = $('#main');
  if (main) window.scrollTo(0, 0);
}

function bindEvents() {
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'installApp') { ev.preventDefault(); requestInstall(); return; }
    const fn = actions[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A' && !el.getAttribute('href')) ev.preventDefault();
    if (el.tagName === 'BUTTON' && el.type === 'submit' && el.form) return;
    ev.preventDefault();
    Promise.resolve().then(() => fn(el, ev)).catch(e => { console.error(e); toast('Er ging iets mis: ' + (e && e.message ? e.message : aiErrMsg(e)), 'err'); });
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      if (modalOpen()) { closeModal(); return; }
      if (ui.drawerLead) { ui.drawerLead = null; renderDrawer(); return; }
    }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[role=button][data-act]')) { ev.preventDefault(); ev.target.click(); }
    if (ev.key === 'Enter' && !ev.shiftKey && ev.target.id === 'chatInput') { ev.preventDefault(); const f = ev.target.form; if (f) f.requestSubmit(); }
  });
  document.addEventListener('submit', ev => {
    const form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    const fn = forms[form.dataset.form];
    if (!fn) return;
    if (Store.readOnly && !['chat', 'importParse', 'apiKey'].includes(form.dataset.form)) { toast('Je kunt hier alleen meekijken.', 'err'); return; }
    Promise.resolve().then(() => fn(form, ev)).catch(e => { console.error(e); toast('Er ging iets mis.', 'err'); });
  });
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (el.dataset && el.dataset.live && lives[el.dataset.live]) lives[el.dataset.live](el);
    const pf = el.closest && el.closest('form[data-form="profile"]');
    if (pf && el.name) { ui.drafts.profile = ui.drafts.profile || {}; ui.drafts.profile[el.name] = el.value; }
  });
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset && el.dataset.change && changes[el.dataset.change]) changes[el.dataset.change](el);
    const pf = el.closest && el.closest('form[data-form="profile"]');
    if (pf && el.name) { ui.drafts.profile = ui.drafts.profile || {}; ui.drafts.profile[el.name] = el.value; }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => { if (ui.pendingRender && !isEditing()) scheduleRender(); }, 0);
  });
  window.addEventListener('hashchange', onRoute);
}

async function boot() {
  const overlay = $('#overlay');
  overlay.innerHTML = '<div id="drawerLayer"></div><div id="modalLayer"></div>';
  bindEvents();
  ui.booted = true;
  onRoute();
  await Promise.all([Store.init(), AI.init(), initDownloads(), initDesktop()]);
  if (Store.mode !== 'db') pruneLog();
  scheduleRender();
  initSiteSync();
}
boot();
