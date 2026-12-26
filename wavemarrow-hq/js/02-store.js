/* ================================================================== */
/* Opslag: gedeelde db in Claude, anders localStorage                  */
/* ================================================================== */
const COLLS = ['leads', 'tasks', 'sites', 'posts', 'quotes', 'log', 'meta'];
const LS_KEY = 'wavemarrow-hq:data:v1';

const Store = {
  mode: 'local',          // 'db' | 'local' | 'memory'
  data: Object.fromEntries(COLLS.map(c => [c, {}])),
  db: null,
  ready: false,
  loaded: new Set(),
  pending: {},            // key -> laatste waarde die nog geschreven moet worden (null = verwijderen)
  running: {},
  inflight: new Set(),    // sleutels waarvan de lokale versie leidend is tot de schrijfactie klaar is
  readOnly: false,
  stale: false,
  unsubs: [],

  get(c, id) { return this.data[c][id]; },
  list(c) { return Object.values(this.data[c]); },

  put(c, obj) {
    if (!obj || !obj.id) throw new Error('Object zonder id');
    const val = clone(obj);
    this.data[c][val.id] = val;
    this.persist(c, val.id, val);
    scheduleRender();
    return val;
  },
  edit(c, id, fn) {
    const cur = this.get(c, id);
    if (!cur) return null;
    const copy = clone(cur);
    fn(copy);
    return this.put(c, copy);
  },
  del(c, id) {
    if (!this.data[c][id]) return;
    delete this.data[c][id];
    this.persist(c, id, null);
    scheduleRender();
  },

  persist(c, id, val) {
    if (this.mode === 'db') { this.queueDb(c, id, val); return; }
    if (this.mode === 'local') this.saveLocal();
  },

  saveLocal: debounce(function () {
    if (Store.mode !== 'local') return;
    const ok = lsSet(LS_KEY, JSON.stringify(Store.data));
    if (!ok && !Store._warnedQuota) {
      Store._warnedQuota = true;
      toast('Opslaan in deze browser lukt niet (vol of geblokkeerd). Maak een back-up via Instellingen.', 'err');
    }
  }, 250),

  queueDb(c, id, val) {
    const key = c + '/' + id;
    this.pending[key] = val;
    this.inflight.add(key);
    if (this.running[key]) return;
    this.running[key] = true;
    (async () => {
      while (Object.prototype.hasOwnProperty.call(this.pending, key)) {
        const v = this.pending[key];
        delete this.pending[key];
        await this.writeOnce(c, id, v);
      }
      this.running[key] = false;
      this.inflight.delete(key);
    })();
  },

  async writeOnce(c, id, v) {
    const ref = this.db.collection(c).doc(id);
    const go = () => (v === null ? ref.delete() : ref.set(v));
    try {
      await go();
    } catch (e) {
      if (e && e.code === 'unavailable') {
        await sleep(400 + Math.random() * 800);
        try { await go(); return; } catch (e2) { e = e2; }
      }
      this.reportError(e);
    }
  },

  reportError(e) {
    const code = e && e.code;
    if (code === 'invalid_argument') {
      if (!this.readOnly) {
        this.readOnly = true;
        toast('Je kunt hier alleen meekijken: wijzigingen worden niet opgeslagen.', 'err');
        scheduleRender();
      }
    } else if (code === 'quota_exceeded') {
      toast('De opslag is vol. Verwijder oude demo-sites of berichten.', 'err');
    } else if (code === 'revoked') {
      toast('De toegang tot de gegevens is ingetrokken.', 'err');
    } else {
      toast('Opslaan is niet gelukt. Probeer het zo opnieuw.', 'err');
    }
  },

  async init() {
    let db = null;
    if (window.claude && typeof window.claude.use === 'function') {
      try { db = await window.claude.use('db'); } catch { db = null; }
    }
    if (db) {
      this.mode = 'db';
      this.db = db;
      this.subscribe();
      return;
    }
    const raw = lsGet(LS_KEY);
    if (raw !== null || lsSet('wavemarrow-hq:probe', '1')) {
      this.mode = 'local';
      lsDel('wavemarrow-hq:probe');
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          for (const c of COLLS) if (parsed && typeof parsed[c] === 'object' && parsed[c]) this.data[c] = parsed[c];
        } catch { toast('De opgeslagen gegevens in deze browser waren beschadigd en zijn niet geladen.', 'err'); }
      }
    } else {
      this.mode = 'memory';
    }
    this.ready = true;
    COLLS.forEach(c => this.loaded.add(c));
  },

  subscribe() {
    const timer = setTimeout(() => { if (!this.ready) { this.stale = true; this.ready = true; scheduleRender(); } }, 10000);
    for (const c of COLLS) {
      const unsub = this.db.collection(c).onSnapshot(snap => {
        const m = {};
        for (const d of snap.docs) {
          if (!d.exists) continue;
          const body = clone(d.data()) || {};
          body.id = d.id;
          m[d.id] = body;
        }
        // Lokale wijzigingen die nog onderweg zijn blijven leidend.
        for (const key of this.inflight) {
          const [kc, kid] = key.split('/');
          if (kc !== c) continue;
          if (this.data[c][kid]) m[kid] = this.data[c][kid]; else delete m[kid];
        }
        this.data[c] = m;
        if (!snap.metadata || !snap.metadata.fromCache) this.loaded.add(c);
        if (this.loaded.size === COLLS.length) {
          clearTimeout(timer);
          this.stale = false;
          this.ready = true;
        }
        scheduleRender();
      }, err => {
        clearTimeout(timer);
        this.ready = true;
        this.stale = true;
        if (err && err.code === 'revoked') toast('De toegang tot de gegevens is ingetrokken.', 'err');
        scheduleRender();
      });
      this.unsubs.push(unsub);
    }
  },

  exportJson() {
    return JSON.stringify({ app: 'wavemarrow-hq', versie: 1, geexporteerd: new Date().toISOString(), data: this.data }, null, 2);
  }
};

/* Gebruikersprofiel met standaardwaarden */
const P = () => {
  const p = { ...DEFAULT_PROFILE, ...(Store.get('meta', 'profile') || {}) };
  if (!Array.isArray(p.pakketten) || !p.pakketten.length) p.pakketten = clone(DEFAULT_PROFILE.pakketten);
  // Oud standaardpakket 'Pro' heet op de website 'Eigen ontwerp': lees het zo, zolang je het niet zelf aanpaste.
  p.pakketten = p.pakketten.map(k => (k && k.id === 'pro' && k.naam === 'Pro' && num(k.prijs) === 1750 ? clone(DEFAULT_PROFILE.pakketten[2]) : k));
  return p;
};

/* ================================================================== */
/* AI: Claude (sample) of eigen API-sleutel, met nette foutafhandeling */
/* ================================================================== */
const KEY_LS = 'wavemarrow-hq:anthropic-key';
const MODEL_LS = 'wavemarrow-hq:anthropic-model';
const AI = {
  mode: 'none',     // 'claude' | 'key' | 'none'
  sample: null,
  blocked: '',      // reden waarom AI niet (meer) beschikbaar is
  inClaude: false,

  async init() {
    this.inClaude = !!(window.claude && typeof window.claude.use === 'function');
    if (this.inClaude) {
      try { this.sample = await window.claude.use('sample'); } catch { this.sample = null; }
      if (this.sample) { this.mode = 'claude'; scheduleRender(); return; }
    }
    this.refreshKeyMode();
    scheduleRender();
  },
  refreshKeyMode() {
    if (this.mode === 'claude') return;
    this.mode = (!this.inClaude && lsGet(KEY_LS)) ? 'key' : 'none';
  },
  ok() { return this.mode !== 'none' && !this.blocked; },
  label() {
    if (this.blocked) return 'Sjabloonmodus';
    if (this.mode === 'claude') return 'Claude verbonden';
    if (this.mode === 'key') return 'Claude via API-sleutel';
    return 'Sjabloonmodus';
  },

  async text(input, opts = {}) {
    if (!this.ok()) throw { code: 'no_ai' };
    try {
      if (this.mode === 'claude') {
        const o = { cache: false };
        if (opts.signal) o.signal = opts.signal;
        if (opts.onText) o.onText = opts.onText;
        if (opts.tier) o.modelTier = opts.tier;
        const r = await (0, this.sample)(input, o);
        return r.text;
      }
      const text = await anthropicCall(input, opts);
      if (opts.onText) opts.onText({ text, delta: text });
      return text;
    } catch (e) { throw this.handle(e); }
  },

  async json(input, opts = {}) {
    if (!this.ok()) throw { code: 'no_ai' };
    try {
      if (this.mode === 'claude') {
        const o = { cache: false };
        if (opts.signal) o.signal = opts.signal;
        if (opts.tier) o.modelTier = opts.tier;
        return await this.sample.json(input, o);
      }
      return parseJsonLoose(await anthropicCall(input, opts));
    } catch (e) { throw this.handle(e); }
  },

  handle(e) {
    const err = (e && typeof e === 'object') ? e : { code: 'upstream_error', message: String(e) };
    const permanent = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'bad_key'];
    if (permanent.includes(err.code)) {
      this.blocked = aiErrMsg(err);
      scheduleRender();
    }
    return err;
  }
};

function aiErrMsg(e) {
  switch (e && e.code) {
    case 'no_ai': return 'Er is geen AI verbonden. Ik gebruik sjablonen.';
    case 'not_granted': return 'Je hebt Claude geen toestemming gegeven voor deze pagina. Ik werk met sjablonen; herlaad de pagina om opnieuw te kiezen.';
    case 'sampling_disabled': return 'Claude is niet beschikbaar voor dit account. Ik werk met sjablonen.';
    case 'bad_key': return 'De API-sleutel wordt niet geaccepteerd. Controleer hem bij Instellingen.';
    case 'rate_limited': return 'Even te veel verzoeken of je gebruikslimiet is bereikt. Probeer het later opnieuw.';
    case 'session_expired': return 'Je sessie bij Claude is verlopen. Log opnieuw in en herlaad de pagina.';
    case 'invalid_json': return 'Het antwoord kwam niet in het juiste formaat terug. Probeer het opnieuw.';
    case 'refused': return 'Claude wilde dit verzoek niet uitvoeren. Formuleer het anders.';
    case 'cancelled': return 'Gestopt.';
    case 'crew_bezig': return 'De content-crew is al bezig. Wacht tot die klaar is.';
    case 'prompt_too_large': return 'Er is te veel tekst meegestuurd. Maak het verzoek korter.';
    case 'empty_completion': return 'Claude gaf een leeg antwoord. Probeer het opnieuw.';
    case 'network': return 'Geen verbinding met de API. Controleer je internet.';
    default: return 'Claude is even niet bereikbaar. Probeer het opnieuw.';
  }
}

async function anthropicCall(input, opts = {}) {
  const key = lsGet(KEY_LS);
  if (!key) throw { code: 'no_ai' };
  const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(m => ({ role: m.role, content: m.content }));
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: opts.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: lsGet(MODEL_LS) || 'claude-opus-5-5',
        max_tokens: opts.maxTokens || 16000,
        fallbacks: 'default',
        messages
      })
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw { code: 'cancelled' };
    throw { code: 'network', message: String(e) };
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).error?.message || ''; } catch { /* geen json */ }
    const code = res.status === 401 || res.status === 403 ? 'bad_key' : res.status === 429 ? 'rate_limited' : res.status === 413 ? 'prompt_too_large' : 'upstream_error';
    throw { code, message: msg || ('HTTP ' + res.status) };
  }
  const j = await res.json();
  if (j.stop_reason === 'refusal') throw { code: 'refused' };
  const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  if (!text.trim()) throw { code: 'empty_completion' };
  return text;
}

function parseJsonLoose(t) {
  const s = String(t || '');
  try { return JSON.parse(s); } catch { /* verder */ }
  const f = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (f) { try { return JSON.parse(f[1]); } catch { /* verder */ } }
  const a = s.search(/[[{]/);
  const b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* verder */ } }
  throw { code: 'invalid_json', text: s };
}

/* ================================================================== */
/* Downloads en klembord                                               */
/* ================================================================== */
let Downloads = null;
async function initDownloads() {
  if (window.claude && typeof window.claude.use === 'function') {
    try { Downloads = await window.claude.use('downloads'); } catch { Downloads = null; }
  }
}
/* Desktop-app: installeren vanuit de Claude-desktopapp, met eigen icoon */
const DesktopApp = { api: null, state: 'unavailable' };
async function initDesktop() {
  if (!(window.claude && typeof window.claude.use === 'function')) return;
  let d = null;
  try { d = await window.claude.use('desktop'); } catch { d = null; }
  if (!d) return;
  DesktopApp.api = d;
  if (d.app && d.app.dock && typeof d.app.dock.setIcon === 'function') {
    try { await d.app.dock.setIcon(drawAppIcon()); } catch (e) { console.error(e); }
  }
  if (d.install && typeof d.install.state === 'function') {
    try { DesktopApp.state = await d.install.state(); } catch { DesktopApp.state = 'unavailable'; }
  }
  scheduleRender();
}
function drawAppIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = 56;
  g.fillStyle = '#2340E8';
  g.beginPath();
  g.moveTo(r, 8); g.arcTo(248, 8, 248, 248, r); g.arcTo(248, 248, 8, 248, r); g.arcTo(8, 248, 8, 8, r); g.arcTo(8, 8, 248, 8, r);
  g.closePath(); g.fill();
  g.fillStyle = '#FFFFFF';
  g.font = '800 168px "Bricolage Grotesque", "Inter", system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText('w', 116, 178);
  g.fillStyle = '#9FB0FF';
  g.beginPath(); g.arc(196, 166, 16, 0, Math.PI * 2); g.fill();
  return c.toDataURL('image/png');
}
function requestInstall() {
  const d = DesktopApp.api;
  if (!d || !d.install) return;
  d.install.request().then(res => {
    if (res === 'installed') { DesktopApp.state = 'installed'; toast('Wavemarrow HQ wordt geïnstalleerd als app.'); }
    else if (res === 'failed') toast('Installeren is niet gelukt. Probeer het via het menu van de pagina: Install as app.', 'err');
    scheduleRender();
  }).catch(() => toast('Installeren kan alleen vanuit de Claude-desktopapp.', 'err'));
}

async function saveFile(filename, data) {
  if (Downloads) {
    try {
      await Downloads.save({ filename, data });
      toast('Bestand opgeslagen: ' + filename);
    } catch (e) {
      if (e && e.code === 'declined') return;
      if (e && e.code === 'rate_limited') { toast('Er staat al een downloadvenster open.', 'err'); return; }
      toast(data instanceof Blob ? 'Downloaden lukt hier niet. Open HQ in je browser en probeer het daar.' : 'Downloaden lukt hier niet. Gebruik Kopiëren.', 'err');
    }
    return;
  }
  if (AI.inClaude) { toast('Downloaden lukt hier niet. Gebruik Kopiëren.', 'err'); return; }
  try {
    const type = filename.endsWith('.json') ? 'application/json' : filename.endsWith('.html') ? 'text/html' : 'text/plain';
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: type + ';charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch { toast('Downloaden lukt hier niet. Gebruik Kopiëren.', 'err'); }
}
async function copyText(text, what = 'Tekst') {
  try {
    await navigator.clipboard.writeText(text);
    toast(what + ' gekopieerd.');
  } catch {
    openModal(`<div class="sheet-head"><h2>Kopieer handmatig</h2><button class="icon-btn" data-act="closeModal" aria-label="Sluiten">${icon('x')}</button></div>
      <p class="muted">Kopiëren via de knop lukt hier niet. Selecteer de tekst en kopieer hem zelf.</p>
      <textarea class="input" id="manualCopy" style="min-height:260px" readonly>${esc(text)}</textarea>`);
    const ta = $('#manualCopy'); if (ta) { ta.focus(); ta.select(); }
  }
}

/* ================================================================== */
/* Toasts                                                              */
/* ================================================================== */
function toast(msg, kind = '') {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'err' ? ' err' : '');
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  const span = document.createElement('span');
  span.textContent = msg;
  const x = document.createElement('button');
  x.className = 'icon-btn'; x.style.color = 'inherit'; x.setAttribute('aria-label', 'Sluiten'); x.innerHTML = icon('x');
  x.onclick = () => el.remove();
  el.append(span, x);
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.remove(), kind === 'err' ? 7000 : 3500);
}
