import { state, save, uid, exById, routineById, addExercise, replaceState, wipe, GROEPEN } from './store.js';
import {
  DAGEN, DAGEN_KORT, MAANDEN, pad, dateKey, fmtDate, fmtShort, fmtTime, fmtDuration, fmtSec, fmtKg, fmtVolume,
  e1rm, isWorkSet, workoutVolume, workSetCount, itemSummary, exerciseHistory, records, findPRs, weekStart,
  plannedPerWeek, weekCounts, weekStreak, trainedOn, nextTraining, lastItem, lastUsed, planLabel, setLabel, plates,
} from './stats.js';
import { MOTIVATIE, volgende } from './messages.js';
import { lineChart, barChart, bindCharts } from './charts.js';
import * as sync from './sync.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
const num = (v) => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

// ---------- Iconen ----------
const I = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  dumbbell: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  fire: '<path d="M12 22c4 0 7-3 7-7 0-3-2-5-3-7-1 2-2 3-3 3 0-3-1-6-4-9 0 4-4 7-4 12 0 5 3 8 7 8z"/>',
  up: '<path d="M18 15l-6-6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

// ---------- Melding, bevestiging, sheet ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

let sheetClose = null;
function openSheet(html, mount) {
  const s = $('#sheet');
  s.innerHTML = `<div class="sheet-bg" data-a="closeSheet"></div><div class="sheet-panel" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  s.hidden = false;
  requestAnimationFrame(() => s.classList.add('open'));
  if (mount) mount(s.querySelector('.sheet-panel'));
}
function closeSheet() {
  const s = $('#sheet');
  s.classList.remove('open');
  setTimeout(() => { s.hidden = true; s.innerHTML = ''; }, 200);
  if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
}
function confirmSheet(text, okLabel, onOk, danger = true) {
  openSheet(`<p class="sheet-text">${esc(text)}</p>
    <div class="row gap"><button class="btn ghost grow" data-a="closeSheet">Annuleren</button>
    <button class="btn ${danger ? 'danger' : 'primary'} grow" id="sheetOk">${esc(okLabel)}</button></div>`, (p) => {
    p.querySelector('#sheetOk').onclick = () => { closeSheet(); onOk(); };
  });
}

// ---------- Motivatie van de dag ----------
function motd() {
  const today = dateKey();
  if (state.motd && state.motd.date === today && MOTIVATIE[state.motd.idx]) return MOTIVATIE[state.motd.idx];
  return nextMotd();
}
function nextMotd() {
  const { idx, state: deck } = volgende(state.deck, MOTIVATIE.length);
  state.deck = deck;
  state.motd = { date: dateKey(), idx };
  save();
  return MOTIVATIE[idx];
}
const REST_TIPS = [
  'Rust is waar je spieren groeien. Geniet ervan.',
  'Goed slapen vannacht telt ook als training.',
  'Een wandeling is prima op een rustdag. Het helpt je herstel.',
  'Eet genoeg eiwit, ook op rustdagen.',
  'Rekken en strekken: je lijf zegt morgen dankjewel.',
  'Herstel is geen luiheid. Het is een deel van het plan.',
];

// ---------- Router ----------
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b, c] = h.split('/');
  return { name: a || 'vandaag', id: b ? decodeURIComponent(b) : null, sub: c || null };
}
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

let lastRouteKey = '';
function render() {
  const r = route();
  const key = location.hash;
  const keepScroll = key === lastRouteKey;
  const y = scrollY;
  lastRouteKey = key;
  let v;
  try {
    v = (VIEWS[r.name] || VIEWS.vandaag)(r);
  } catch (err) {
    console.error(err);
    v = { title: 'Oeps', html: `<div class="card"><p>Er ging iets mis bij het tonen van dit scherm.</p><p class="muted small">${esc(err.message)}</p><a class="btn" href="#/">Naar Vandaag</a></div>` };
  }
  document.title = v.title === 'IJzer' ? 'IJzer' : `${v.title} · IJzer`;
  $('#title').textContent = v.title;
  const back = $('#backBtn');
  back.hidden = !v.back;
  back.dataset.href = v.back || '';
  $('#topActions').innerHTML = v.actions || '';
  view.innerHTML = v.html;
  document.body.dataset.route = r.name;
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (v.tab || r.name)));
  $('#tabTraining').classList.toggle('live', !!state.active);
  if (v.after) v.after();
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
  updateClocks();
  manageWakeLock();
}

// ---------- Vandaag ----------
function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Goeienacht' : h < 12 ? 'Goeiemorgen' : h < 18 ? 'Goeiemiddag' : 'Goeienavond';
}

function weekStrip() {
  const start = weekStart(Date.now());
  const today = dateKey();
  let html = '<div class="weekstrip">';
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const k = dateKey(d);
    const planned = state.schedule.days[d.getDay()].on;
    const done = trainedOn(k);
    const cls = [done ? 'done' : '', planned ? 'planned' : '', k === today ? 'today' : '', !done && planned && k < today ? 'missed' : ''].join(' ');
    html += `<div class="wd ${cls}"><span>${DAGEN_KORT[d.getDay()]}</span><i>${done ? icon('check') : d.getDate()}</i></div>`;
  }
  return html + '</div>';
}

function workoutCard(w) {
  const names = w.items.map((it) => exById(it.exId)?.name).filter(Boolean);
  return `<a class="card link wcard" href="#/historie/${w.id}">
    <div class="row between"><strong>${esc(w.name || 'Training')}</strong><span class="muted small">${fmtShort(w.start)}</span></div>
    <div class="meta">${fmtDuration((w.end || w.start) - w.start)} · ${workSetCount(w)} sets · ${fmtVolume(workoutVolume(w))}</div>
    <div class="muted small clamp">${esc(names.join(', ') || 'Geen oefeningen')}</div>
  </a>`;
}

const VIEWS = {
  vandaag() {
    const now = new Date();
    const today = dateKey();
    const day = state.schedule.days[now.getDay()];
    const doneToday = trainedOn(today);
    const routine = day.routineId ? routineById(day.routineId) : null;
    const { streak, goal, thisWeek } = weekStreak();
    let hero = '';

    if (state.active) {
      hero += `<a class="card live-card link" href="#/training">
        <div class="row between"><span class="pill live">● Bezig</span><span data-elapsed="${state.active.start}" class="mono"></span></div>
        <h2>${esc(state.active.name || 'Training')}</h2>
        <p class="muted">${workSetCount(state.active)} sets afgevinkt. Tik om verder te gaan.</p></a>`;
    }

    if (day.on && !doneToday) {
      hero += `<section class="card hero">
        <div class="eyebrow">${icon('fire')} Vandaag is trainingsdag</div>
        <h2>${esc(routine ? routine.name : 'Training')} <span class="muted">om ${esc(day.time)}</span></h2>
        <blockquote class="motd" id="motd">${esc(motd())}</blockquote>
        ${routine && routine.items.length ? `<ul class="plan">${routine.items.map((ri) => { const ex = exById(ri.exId); return ex ? `<li><span>${esc(ex.name)}</span><b>${esc(planLabel(ri, ex.type))}</b></li>` : ''; }).join('')}</ul>` : ''}
        <div class="row gap">
          ${state.active ? '' : `<button class="btn primary grow" data-a="startRoutine" data-id="${routine ? routine.id : ''}">${icon('dumbbell')} Start ${esc(routine ? routine.name : 'training')}</button>`}
          <button class="btn ghost icon-btn" data-a="newMotd" aria-label="Ander motivatiebericht">${icon('shuffle')}</button>
        </div>
      </section>`;
    } else if (doneToday) {
      const w = state.workouts.filter((x) => dateKey(x.start) === today).sort((a, b) => b.start - a.start)[0];
      hero += `<section class="card hero done">
        <div class="eyebrow">${icon('check')} Gedaan voor vandaag</div>
        <h2>Lekker gewerkt.</h2>
        <p class="muted">${esc(w.name || 'Training')}: ${workSetCount(w)} sets, ${fmtVolume(workoutVolume(w))} verzet in ${fmtDuration((w.end || w.start) - w.start)}.</p>
        <blockquote class="motd">${esc(motd())}</blockquote>
      </section>`;
    } else {
      const next = nextTraining();
      const nr = next && next.day.routineId ? routineById(next.day.routineId) : null;
      hero += `<section class="card hero rest">
        <div class="eyebrow">Rustdag</div>
        <h2>${next ? `Volgende: ${next.offset === 1 ? 'morgen' : DAGEN[next.date.getDay()]} om ${esc(next.day.time)}` : 'Geen trainingen gepland'}</h2>
        <p class="muted">${next ? (nr ? esc(nr.name) + '. ' : '') + REST_TIPS[now.getDate() % REST_TIPS.length] : 'Plan je trainingsdagen, dan krijg je op die dagen een herinnering met een motivatiebericht.'}</p>
        ${next ? '' : '<a class="btn primary" href="#/planning">Trainingsdagen plannen</a>'}
      </section>`;
    }

    let nudges = '';
    if (!state.sync.pushOn && plannedPerWeek() > 0) {
      nudges += `<a class="card nudge link" href="#/planning">${icon('bell')}<div><strong>Zet meldingen aan</strong><p class="muted small">Dan krijg je op trainingsdagen automatisch een herinnering en een motivatiebericht.</p></div></a>`;
    }
    if (installPrompt) {
      nudges += `<button class="card nudge link" data-a="install">${icon('plus')}<div><strong>Installeer IJzer</strong><p class="muted small">Zet de app op je beginscherm, dan opent hij als een echte app.</p></div></button>`;
    } else if (sync.isIOS() && !sync.isStandalone() && !state.settings.iosHintHidden) {
      nudges += `<div class="card nudge">${icon('plus')}<div><strong>Zet IJzer op je beginscherm</strong><p class="muted small">Tik in Safari op Deel en dan op "Zet op beginscherm". Op iPhone werken meldingen alleen zo.</p><button class="linkbtn small" data-a="hideIosHint">Niet meer tonen</button></div></div>`;
    }

    const last = [...state.workouts].sort((a, b) => b.start - a.start)[0];
    const routines = state.routines.map((r) => `<button class="chip-btn" data-a="startRoutine" data-id="${r.id}">${esc(r.name)}</button>`).join('');

    return {
      title: 'IJzer',
      actions: `<a class="icon-btn" href="#/instellingen" aria-label="Instellingen">${icon('gear')}</a>`,
      html: `
        <p class="greet">${greeting()} 👋</p>
        ${hero}
        <section class="card">
          <div class="row between"><h3>Deze week</h3><a class="small" href="#/planning">Planning</a></div>
          ${weekStrip()}
          <div class="stats3">
            <div><b>${thisWeek}<small>/${goal}</small></b><span>deze week</span></div>
            <div><b>${streak}</b><span>${streak === 1 ? 'week' : 'weken'} op rij</span></div>
            <div><b>${state.workouts.length}</b><span>trainingen</span></div>
          </div>
        </section>
        ${nudges}
        ${state.active ? '' : `<section class="card">
          <h3>Snel starten</h3>
          <div class="chips">${routines}<button class="chip-btn ghost" data-a="startEmpty">${icon('plus')} Lege training</button></div>
        </section>`}
        ${last ? `<h3 class="section">Laatste training</h3>${workoutCard(last)}` : `<section class="card"><h3>Welkom bij IJzer</h3><p class="muted">Log je trainingen met gewicht, herhalingen en oefeningen. Plan je trainingsdagen en krijg op die dagen een herinnering met een motivatiebericht. Begin met een schema hierboven of een lege training.</p></section>`}
      `,
    };
  },

  // ---------- Training ----------
  training() {
    if (!state.active) {
      const list = state.routines.map((r) => `
        <div class="card">
          <div class="row between"><strong>${esc(r.name)}</strong><a class="small" href="#/schema/${r.id}">Bewerken</a></div>
          <p class="muted small">${esc(r.items.map((i) => exById(i.exId)?.name).filter(Boolean).join(', ') || 'Nog geen oefeningen')}</p>
          <button class="btn primary" data-a="startRoutine" data-id="${r.id}">${icon('dumbbell')} Start</button>
        </div>`).join('');
      return {
        title: 'Training',
        html: `
          <button class="btn primary big" data-a="startEmpty">${icon('plus')} Lege training starten</button>
          <div class="row between section"><h3>Schema's</h3><a class="small" href="#/schemas">Beheren</a></div>
          ${list || '<p class="muted">Nog geen schema\'s. Maak er een aan bij Schema\'s.</p>'}
        `,
      };
    }
    return editorView(state.active, 'live');
  },

  klaar(r) {
    const w = state.workouts.find((x) => x.id === r.id);
    if (!w) return VIEWS.historie(r);
    const prs = findPRs(w);
    const msg = MOTIVATIE[(w.start / 1000 | 0) % MOTIVATIE.length];
    return {
      title: 'Klaar!',
      tab: 'training',
      html: `
        <section class="card hero done center">
          <div class="big-emoji">💪</div>
          <h2>Training voltooid</h2>
          <p class="muted">${esc(w.name || 'Training')} · ${fmtDate(w.start)}</p>
          <div class="stats3">
            <div><b>${fmtDuration(w.end - w.start)}</b><span>duur</span></div>
            <div><b>${workSetCount(w)}</b><span>sets</span></div>
            <div><b>${fmtVolume(workoutVolume(w))}</b><span>volume</span></div>
          </div>
        </section>
        ${prs.length ? `<section class="card"><h3>${icon('trophy')} Nieuwe records</h3><ul class="prlist">${prs.map((p) => `<li><span>${esc(p.ex.name)}</span><span class="muted small">${esc(p.kind)}</span><b>${esc(p.value)}</b></li>`).join('')}</ul></section>` : ''}
        <blockquote class="motd card">${esc(msg)}</blockquote>
        <div class="row gap"><a class="btn grow" href="#/historie/${w.id}">Bekijk training</a><a class="btn primary grow" href="#/">Klaar</a></div>
      `,
    };
  },

  // ---------- Historie ----------
  historie(r) {
    if (r.id && r.sub === 'bewerk') {
      const w = state.workouts.find((x) => x.id === r.id);
      if (!w) return VIEWS.historie({});
      if (!editDraft || editDraft.id !== w.id) editDraft = JSON.parse(JSON.stringify(w));
      return editorView(editDraft, 'edit');
    }
    if (r.id) return workoutDetail(r.id);
    editDraft = null;

    const ym = calMonth;
    const ws = [...state.workouts].sort((a, b) => b.start - a.start);
    const weeks = weekCounts(12);
    const goal = plannedPerWeek();
    const bars = weeks.map((w, i) => ({ x: fmtShort(w.start), y: w.count, hi: i === weeks.length - 1, tip: `Week van ${fmtShort(w.start)}: ${w.count} ${w.count === 1 ? 'training' : 'trainingen'}, ${fmtVolume(w.volume)}` }));
    let list = '', month = '';
    for (const w of ws) {
      const d = new Date(w.start);
      const m = `${MAANDEN[d.getMonth()]} ${d.getFullYear()}`;
      if (m !== month) { list += `<h3 class="section">${m}</h3>`; month = m; }
      list += workoutCard(w);
    }
    return {
      title: 'Historie',
      html: `
        <section class="card">${calendar(ym)}</section>
        <section class="card"><h3>Trainingen per week</h3>${barChart(bars, { goal })}</section>
        ${list || '<div class="card"><p class="muted">Nog geen trainingen. Na je eerste training zie je hem hier.</p></div>'}
      `,
      after: () => bindCharts(view),
    };
  },

  // ---------- Oefeningen ----------
  oefeningen() {
    return {
      title: 'Oefeningen',
      actions: `<button class="icon-btn" data-a="newExercise" aria-label="Nieuwe oefening">${icon('plus')}</button>`,
      html: `
        <input class="search" type="search" placeholder="Zoek een oefening" value="${esc(exFilter.q)}" data-in="exq" autocomplete="off">
        <div class="chips scroll">${['Alle', 'Gedaan', ...GROEPEN].map((g) => `<button class="chip-btn ${exFilter.g === g ? 'on' : ''}" data-a="exGroup" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
        <div id="exList">${exerciseList()}</div>
      `,
    };
  },

  oefening(r) {
    const ex = exById(r.id);
    if (!ex) return VIEWS.oefeningen(r);
    const h = exerciseHistory(ex.id);
    const rec = records(ex.id);
    const metric = exMetric[ex.type] || (ex.type === 'kg' ? 'e1rm' : ex.type === 'bw' ? 'reps' : 'tijd');
    const metrics = ex.type === 'kg' ? [['e1rm', 'Geschatte 1RM'], ['max', 'Zwaarste set'], ['vol', 'Volume']]
      : ex.type === 'bw' ? [['reps', 'Herhalingen'], ['max', 'Extra gewicht'], ['vol', 'Volume']]
        : [['tijd', 'Langste tijd']];
    const val = (e) => metric === 'e1rm' ? Math.round(e.best1 * 10) / 10 : metric === 'max' ? e.maxW : metric === 'vol' ? Math.round(e.vol) : metric === 'reps' ? e.maxR : e.maxT;
    const unit = metric === 'reps' ? '×' : metric === 'tijd' ? 's' : 'kg';
    const pts = h.filter((e) => metric !== 'e1rm' || e.best1 > 0).map((e) => ({ x: fmtShort(e.workout.start), y: val(e), tip: `${fmtShort(e.workout.start)}: ${metric === 'tijd' ? fmtSec(val(e)) : fmtKg(val(e)) + ' ' + unit}` }));
    const cards = ex.type === 'kg' ? [
      ['Zwaarste set', rec.maxW ? `${fmtKg(rec.maxW)} kg` : '–'],
      ['Geschatte 1RM', rec.best1 ? `${fmtKg(Math.round(rec.best1 * 10) / 10)} kg` : '–'],
      ['Meeste volume', rec.vol ? fmtVolume(rec.vol) : '–'],
      ['Keer gedaan', rec.count],
    ] : ex.type === 'bw' ? [
      ['Meeste herhalingen', rec.maxR ? `${rec.maxR}×` : '–'],
      ['Meeste extra gewicht', rec.maxW ? `${fmtKg(rec.maxW)} kg` : '–'],
      ['Keer gedaan', rec.count],
    ] : [
      ['Langste tijd', rec.maxT ? fmtSec(rec.maxT) : '–'],
      ['Keer gedaan', rec.count],
    ];
    const hist = [...h].reverse().map((e) => `
      <a class="hrow link" href="#/historie/${e.workout.id}">
        <div class="row between"><strong>${fmtDate(e.workout.start)}</strong><span class="muted small">${esc(e.workout.name || '')}</span></div>
        <div class="sets-inline">${e.item.sets.filter(isWorkSet).map((s) => `<span>${esc(setLabel(s, ex.type))}</span>`).join('')}</div>
      </a>`).join('');
    const typeLabel = { kg: 'Gewicht × herhalingen', bw: 'Lichaamsgewicht', tijd: 'Tijd' }[ex.type];
    return {
      title: ex.name,
      back: '#/oefeningen',
      tab: 'oefeningen',
      actions: `<button class="icon-btn" data-a="editExercise" data-id="${ex.id}" aria-label="Bewerken">${icon('edit')}</button>`,
      html: `
        <p class="muted small">${esc(ex.group)} · ${typeLabel}${ex.custom ? ' · eigen oefening' : ''}</p>
        <div class="statgrid">${cards.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('')}</div>
        <section class="card">
          <div class="seg">${metrics.map(([k, l]) => `<button class="${k === metric ? 'on' : ''}" data-a="exMetric" data-type="${ex.type}" data-m="${k}">${l}</button>`).join('')}</div>
          <h3 class="charttitle">${esc(metrics.find((m) => m[0] === metric)[1])} per training</h3>
          ${lineChart(pts, { unit })}
          ${metric === 'e1rm' ? '<p class="muted tiny">Geschatte 1RM = het gewicht dat je waarschijnlijk één keer zou kunnen tillen, berekend uit sets tot 12 herhalingen (formule van Epley).</p>' : ''}
        </section>
        <h3 class="section">Geschiedenis</h3>
        <div class="card flush">${hist || '<p class="muted pad">Nog niet gedaan.</p>'}</div>
      `,
      after: () => bindCharts(view),
    };
  },

  // ---------- Schema's ----------
  schemas() {
    return {
      title: "Schema's",
      back: '#/training',
      tab: 'training',
      actions: `<button class="icon-btn" data-a="newRoutine" aria-label="Nieuw schema">${icon('plus')}</button>`,
      html: `<p class="muted small">Een schema is een vaste training met oefeningen, sets en herhalingen. Koppel schema's aan dagen in je planning.</p>
        ${state.routines.map((r) => `<a class="card link" href="#/schema/${r.id}"><strong>${esc(r.name)}</strong>${(() => { const d = DAY_ORDER.filter((k) => state.schedule.days[k].on && state.schedule.days[k].routineId === r.id); return d.length ? ` <span class="muted small">· ${d.map((k) => DAGEN[k]).join(', ')}</span>` : ''; })()}<ul class="plan">${r.items.map((i) => { const ex = exById(i.exId); return ex ? `<li><span>${esc(ex.name)}</span><b>${esc(planLabel(i, ex.type))}</b></li>` : ''; }).join('')}</ul></a>`).join('') || '<p class="muted">Nog geen schema\'s.</p>'}
        <button class="btn" data-a="newRoutine">${icon('plus')} Nieuw schema</button>`,
    };
  },

  schema(r) {
    const rt = routineById(r.id);
    if (!rt) return VIEWS.schemas(r);
    const items = rt.items.map((it, i) => {
      const ex = exById(it.exId);
      return `<div class="card ritem">
        <div class="row between"><strong>${esc(ex ? ex.name : 'Onbekende oefening')}</strong>
          <div class="row">
            <button class="icon-btn sm" data-a="rMove" data-i="${i}" data-d="-1" aria-label="Omhoog" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
            <button class="icon-btn sm" data-a="rMove" data-i="${i}" data-d="1" aria-label="Omlaag" ${i === rt.items.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
            <button class="icon-btn sm" data-a="rRemove" data-i="${i}" aria-label="Verwijderen">${icon('trash')}</button>
          </div></div>
        <div class="row gap center-y">
          <label class="mini">Sets <input inputmode="numeric" data-in="rSets" data-i="${i}" value="${it.sets}"></label>
          <label class="mini">${ex && ex.type === 'tijd' ? 'Seconden' : 'Herhalingen'} <input inputmode="numeric" data-in="rReps" data-i="${i}" value="${esc(it.reps)}"></label>
          ${ex && ex.type !== 'tijd' ? `<label class="mini">${ex.type === 'bw' ? '+kg' : 'Kg'} <input inputmode="decimal" data-in="rW" data-i="${i}" value="${it.w ?? ''}" placeholder="–"></label>` : ''}
        </div>
        ${(() => { const u = ex ? lastUsed(it.exId) : null; return u && ex.type !== 'tijd' ? `<p class="muted tiny">Laatst: ${esc(setLabel(u, ex.type))} op ${fmtShort(u.date)}</p>` : ''; })()}
        <input class="rnote" data-in="rNote" data-i="${i}" value="${esc(it.note || '')}" placeholder="Notitie (bijv. licht, per been)" maxlength="80" aria-label="Notitie">
      </div>`;
    }).join('');
    return {
      title: rt.name,
      back: '#/schemas',
      tab: 'training',
      html: `
        <label class="field">Naam<input data-in="rName" value="${esc(rt.name)}" maxlength="40"></label>
        ${items || '<p class="muted">Voeg oefeningen toe aan dit schema.</p>'}
        <button class="btn" data-a="rAdd">${icon('plus')} Oefening toevoegen</button>
        <div class="row gap section">
          ${state.active ? '' : `<button class="btn primary grow" data-a="startRoutine" data-id="${rt.id}">${icon('dumbbell')} Start dit schema</button>`}
          <button class="btn danger" data-a="rDelete">${icon('trash')}</button>
        </div>`,
    };
  },

  // ---------- Planning ----------
  planning() {
    const s = state.schedule;
    const days = DAY_ORDER.map((d) => {
      const day = s.days[d];
      return `<div class="dayrow ${day.on ? 'on' : ''}">
        <label class="switch"><input type="checkbox" data-in="dayOn" data-d="${d}" ${day.on ? 'checked' : ''}><span></span></label>
        <span class="dayname">${DAGEN[d]}</span>
        <input type="time" data-in="dayTime" data-d="${d}" value="${day.time}" ${day.on ? '' : 'disabled'} aria-label="Tijd op ${DAGEN[d]}">
        <select data-in="dayRoutine" data-d="${d}" ${day.on ? '' : 'disabled'} aria-label="Schema op ${DAGEN[d]}">
          <option value="">Vrij</option>
          ${state.routines.map((r) => `<option value="${r.id}" ${day.routineId === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
        </select>
      </div>`;
    }).join('');
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const on = state.sync.pushOn && perm === 'granted';
    let status;
    if (on) status = `<p class="ok">${icon('check')} Meldingen staan aan op dit toestel.</p>`;
    else if (perm === 'denied') status = '<p class="warn">Meldingen zijn geblokkeerd. Zet ze aan in de instellingen van je browser of telefoon voor deze site.</p>';
    else if (sync.isIOS() && !sync.isStandalone()) status = '<p class="warn">Op iPhone werken meldingen alleen als je IJzer op je beginscherm zet: tik op Deel en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm.</p>';
    else if (!sync.pushSupported()) status = '<p class="warn">Deze browser ondersteunt geen pushmeldingen.</p>';
    else status = '<p class="muted">Meldingen staan uit.</p>';
    return {
      title: 'Planning',
      actions: `<a class="icon-btn" href="#/instellingen" aria-label="Instellingen">${icon('gear')}</a>`,
      html: `
        <section class="card">
          <h3>Trainingsdagen</h3>
          <p class="muted small">Kies op welke dagen je traint, hoe laat, en eventueel welk schema.</p>
          <div class="days">${days}</div>
        </section>
        <section class="card">
          <h3>Meldingen</h3>
          ${status}
          <div class="row gap">${on
            ? `<button class="btn grow" data-a="testPush">Stuur testmelding</button><button class="btn ghost" data-a="disablePush">Uitzetten</button>`
            : `<button class="btn primary grow" data-a="enablePush">${icon('bell')} Meldingen aanzetten</button>`}</div>
          <div class="setting">
            <label class="switch"><input type="checkbox" data-in="remindOn" ${s.remindOn ? 'checked' : ''}><span></span></label>
            <div class="grow"><strong>Herinnering op de dag zelf</strong><p class="muted small">Met je schema, de tijd en een motivatiebericht.</p></div>
            <input type="time" data-in="remindAt" value="${s.remindAt}" ${s.remindOn ? '' : 'disabled'} aria-label="Tijd van de herinnering">
          </div>
          <div class="setting">
            <label class="switch"><input type="checkbox" data-in="preOn" ${s.preOn ? 'checked' : ''}><span></span></label>
            <div class="grow"><strong>Motivatie vlak voor de training</strong><p class="muted small">Een nieuw motivatiebericht, zodat je echt gaat.</p></div>
            <select data-in="preMin" ${s.preOn ? '' : 'disabled'} aria-label="Hoe lang van tevoren">
              ${[15, 30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${s.preMin === m ? 'selected' : ''}>${m < 60 ? m + ' min' : (m / 60).toLocaleString('nl-NL') + ' uur'} ervoor</option>`).join('')}
            </select>
          </div>
          <p class="muted tiny">Heb je die dag al getraind? Dan krijg je geen meldingen meer. De ${MOTIVATIE.length} motivatieberichten rouleren: je krijgt pas een bericht opnieuw als ze allemaal een keer zijn langsgekomen.</p>
        </section>
        <a class="card link" href="#/schemas"><strong>Schema's beheren</strong><p class="muted small">Maak vaste trainingen aan om aan dagen te koppelen.</p></a>
      `,
    };
  },

  // ---------- Instellingen ----------
  instellingen() {
    const st = state.settings;
    const sel = (key, opts, fmt) => `<select data-in="setting" data-k="${key}">${opts.map((o) => `<option value="${o}" ${st[key] === o ? 'selected' : ''}>${fmt(o)}</option>`).join('')}</select>`;
    const sw = (key, label, sub) => `<div class="setting"><div class="grow"><strong>${label}</strong>${sub ? `<p class="muted small">${sub}</p>` : ''}</div><label class="switch"><input type="checkbox" data-in="settingBool" data-k="${key}" ${st[key] ? 'checked' : ''}><span></span></label></div>`;
    const lb = state.sync.lastBackup;
    return {
      title: 'Instellingen',
      back: '#/',
      tab: 'vandaag',
      html: `
        <section class="card">
          <h3>Training</h3>
          <div class="setting"><div class="grow"><strong>Rusttimer</strong><p class="muted small">Standaard rust tussen sets.</p></div>${sel('rest', [30, 45, 60, 75, 90, 120, 150, 180, 240, 300], fmtSec)}</div>
          ${sw('autoRest', 'Timer automatisch starten', 'Na het afvinken van een set.')}
          ${sw('sound', 'Geluid als de rust voorbij is')}
          ${sw('vibrate', 'Trillen als de rust voorbij is')}
          <div class="setting"><div class="grow"><strong>Stapgrootte gewicht</strong><p class="muted small">Voor de + en − knoppen.</p></div>${sel('step', [0.5, 1, 1.25, 2, 2.5, 5], (v) => fmtKg(v) + ' kg')}</div>
          <div class="setting"><div class="grow"><strong>Gewicht van de stang</strong><p class="muted small">Voor de schijvencalculator.</p></div>${sel('bar', [7.5, 10, 15, 20], (v) => fmtKg(v) + ' kg')}</div>
        </section>
        <section class="card">
          <h3>Reservekopie in de cloud</h3>
          <p class="muted small">Je data staat op dit toestel. Met een reservekopie zet je alles terug op een nieuwe telefoon met je sync-code.</p>
          <div class="setting"><div class="grow"><strong>Automatisch na elke training</strong></div><label class="switch"><input type="checkbox" data-in="autoBackup" ${state.sync.autoBackup ? 'checked' : ''}><span></span></label></div>
          <p class="muted small">${lb ? `Laatste kopie: ${fmtDate(lb)} om ${fmtTime(lb)}.` : 'Nog geen reservekopie gemaakt.'}</p>
          <div class="row gap wrap"><button class="btn" data-a="backupNow">Nu kopie maken</button><button class="btn ghost" data-a="showCode">Sync-code tonen</button><button class="btn ghost" data-a="restore">Terugzetten</button></div>
        </section>
        <section class="card">
          <h3>Exporteren en importeren</h3>
          <div class="row gap wrap">
            <button class="btn" data-a="exportJson">Export (JSON)</button>
            <button class="btn" data-a="exportCsv">Export (CSV voor Excel)</button>
            <label class="btn ghost">Importeren<input type="file" accept="application/json,.json" data-in="importFile" hidden></label>
          </div>
        </section>
        <section class="card">
          <h3>Gevarenzone</h3>
          <button class="btn danger" data-a="wipe">Alle data wissen</button>
        </section>
        <p class="muted tiny center">IJzer · ${state.workouts.length} trainingen · ${state.exercises.length} oefeningen · ${MOTIVATIE.length} motivatieberichten</p>
      `,
    };
  },
};

// ---------- Kalender ----------
let calMonth = (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })();
function calendar({ y, m }) {
  const first = new Date(y, m, 1);
  const startPad = (first.getDay() + 6) % 7;
  const daysIn = new Date(y, m + 1, 0).getDate();
  const today = dateKey();
  const byDay = {};
  for (const w of state.workouts) (byDay[dateKey(w.start)] ||= []).push(w);
  let cells = '';
  for (let i = 0; i < startPad; i++) cells += '<span></span>';
  let count = 0;
  for (let d = 1; d <= daysIn; d++) {
    const date = new Date(y, m, d);
    const k = dateKey(date);
    const done = byDay[k];
    if (done) count++;
    const planned = state.schedule.days[date.getDay()].on && k >= today;
    const cls = `${done ? 'done' : ''} ${planned ? 'planned' : ''} ${k === today ? 'today' : ''}`;
    cells += done ? `<a class="cd ${cls}" href="#/historie/${done[0].id}" aria-label="${fmtDate(date)}: getraind">${d}</a>` : `<span class="cd ${cls}">${d}</span>`;
  }
  return `<div class="row between cal-head">
      <button class="icon-btn sm" data-a="calNav" data-d="-1" aria-label="Vorige maand">${icon('back')}</button>
      <strong>${MAANDEN[m]} ${y} <span class="muted small">· ${count} ${count === 1 ? 'training' : 'trainingen'}</span></strong>
      <button class="icon-btn sm flip" data-a="calNav" data-d="1" aria-label="Volgende maand">${icon('back')}</button>
    </div>
    <div class="cal">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => `<b>${d}</b>`).join('')}${cells}</div>
    <div class="legend"><span><i class="lg done"></i>getraind</span><span><i class="lg planned"></i>gepland</span></div>`;
}

// ---------- Trainingsdetail ----------
function workoutDetail(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return { title: 'Niet gevonden', back: '#/historie', tab: 'historie', html: '<p class="muted">Deze training bestaat niet meer.</p>' };
  const prs = findPRs(w);
  const items = w.items.map((it) => {
    const ex = exById(it.exId);
    const type = ex ? ex.type : 'kg';
    const sum = itemSummary(it, type);
    const rows = it.sets.filter((s) => s.done).map((s, j) => `<tr class="${s.warm ? 'warm' : ''}"><td>${s.warm ? 'W' : j + 1}</td><td>${esc(setLabel(s, type))}</td><td class="muted small">${type === 'kg' && e1rm(s.w, s.r) && !s.warm ? '≈ ' + fmtKg(Math.round(e1rm(s.w, s.r))) + ' kg 1RM' : ''}</td></tr>`).join('');
    return `<section class="card">
      <div class="row between"><a href="#/oefening/${it.exId}"><strong>${esc(ex ? ex.name : 'Onbekende oefening')}</strong></a>${sum && sum.vol ? `<span class="muted small">${fmtVolume(sum.vol)}</span>` : ''}</div>
      ${it.note ? `<p class="muted small">${esc(it.note)}</p>` : ''}
      <table class="sets">${rows || '<tr><td class="muted">Geen sets</td></tr>'}</table>
    </section>`;
  }).join('');
  return {
    title: w.name || 'Training',
    back: '#/historie',
    tab: 'historie',
    actions: `<a class="icon-btn" href="#/historie/${w.id}/bewerk" aria-label="Bewerken">${icon('edit')}</a>`,
    html: `
      <p class="muted">${fmtDate(w.start)} · ${fmtTime(w.start)}–${fmtTime(w.end || w.start)}</p>
      <div class="statgrid">
        <div class="stat"><span>Duur</span><b>${fmtDuration((w.end || w.start) - w.start)}</b></div>
        <div class="stat"><span>Sets</span><b>${workSetCount(w)}</b></div>
        <div class="stat"><span>Volume</span><b>${fmtVolume(workoutVolume(w))}</b></div>
        <div class="stat"><span>Records</span><b>${prs.length}</b></div>
      </div>
      ${prs.length ? `<section class="card"><h3>${icon('trophy')} Records in deze training</h3><ul class="prlist">${prs.map((p) => `<li><span>${esc(p.ex.name)}</span><span class="muted small">${esc(p.kind)}</span><b>${esc(p.value)}</b></li>`).join('')}</ul></section>` : ''}
      ${w.notes ? `<section class="card"><h3>Notities</h3><p>${esc(w.notes)}</p></section>` : ''}
      ${items}
      <div class="row gap section">
        ${state.active ? '' : `<button class="btn primary grow" data-a="repeatWorkout" data-id="${w.id}">${icon('repeat')} Herhaal</button>`}
        <a class="btn grow" href="#/historie/${w.id}/bewerk">${icon('edit')} Bewerken</a>
        <button class="btn danger" data-a="deleteWorkout" data-id="${w.id}" aria-label="Verwijderen">${icon('trash')}</button>
      </div>`,
  };
}

// ---------- Trainings-editor (live en achteraf bewerken) ----------
let editDraft = null;
const target = () => (route().name === 'training' ? state.active : editDraft);

function suggestion(w, it, j, prevSets) {
  for (let k = j - 1; k >= 0; k--) {
    const s = it.sets[k];
    if (!s.warm && (s.w != null || s.r != null || s.t != null)) return { w: s.w, r: s.r, t: s.t };
  }
  const p = prevSets[j] || prevSets[prevSets.length - 1];
  if (p) return { w: p.w, r: p.r, t: p.t };
  if (it.target) return { w: it.target.w ?? null, r: it.target.reps, t: it.target.reps };
  return { w: null, r: null, t: null };
}

function editorView(w, mode) {
  const items = w.items.map((it, i) => {
    const ex = exById(it.exId) || { name: 'Onbekende oefening', type: 'kg' };
    const prev = lastItem(it.exId, w.id);
    const prevSets = prev ? prev.item.sets.filter(isWorkSet) : [];
    const before = state.workouts.filter((x) => x.id !== w.id && x.start < w.start);
    const rec = records(it.exId, before);
    let workIdx = 0;
    const rows = it.sets.map((s, j) => {
      const sg = suggestion(w, it, j, prevSets);
      const label = s.warm ? 'W' : ++workIdx;
      const prevLabel = !s.warm && prevSets[workIdx - 1] ? setLabel(prevSets[workIdx - 1], ex.type) : '–';
      let pr = false;
      if (s.done && !s.warm && rec.count) {
        if (ex.type === 'kg') pr = (s.w || 0) > rec.maxW || e1rm(s.w, s.r) > rec.best1 + 0.01;
        else if (ex.type === 'bw') pr = (s.w || 0) > rec.maxW || (!s.w && (s.r || 0) > rec.maxR);
        else pr = (s.t || 0) > rec.maxT;
      }
      const inp = (f, ph, cls = '') => `<input class="${cls}" inputmode="decimal" data-in="set" data-i="${i}" data-j="${j}" data-f="${f}" value="${s[f] ?? ''}" placeholder="${ph ?? ''}" aria-label="${f === 'w' ? 'Gewicht' : f === 'r' ? 'Herhalingen' : 'Seconden'}" enterkeyhint="next">`;
      const fields = ex.type === 'tijd'
        ? inp('t', sg.t, 'span2')
        : inp('w', ex.type === 'bw' ? (sg.w ?? '+0') : sg.w) + inp('r', sg.r);
      return `<div class="setrow ${s.done ? 'done' : ''} ${s.warm ? 'warm' : ''}">
        <button class="setno" data-a="setMenu" data-i="${i}" data-j="${j}" aria-label="Opties voor set ${label}">${label}</button>
        <span class="prev" data-a="usePrev" data-i="${i}" data-j="${j}">${esc(prevLabel)}</span>
        ${fields}
        <button class="tick" data-a="toggleSet" data-i="${i}" data-j="${j}" aria-label="Set afvinken">${pr ? icon('trophy') : icon('check')}</button>
      </div>`;
    }).join('');
    const cols = ex.type === 'tijd' ? '<span>Sec</span>' : `<span>${ex.type === 'bw' ? '+kg' : 'kg'}</span><span>${'Reps'}</span>`;
    return `<section class="card exblock" id="ex-${i}">
      <div class="row between">
        <a href="#/oefening/${it.exId}" class="exname">${esc(ex.name)}</a>
        <button class="icon-btn sm" data-a="itemMenu" data-i="${i}" aria-label="Opties">${icon('dots')}</button>
      </div>
      ${it.note ? `<p class="muted small note">${esc(it.note)}</p>` : ''}
      <div class="sethead ${ex.type === 'tijd' ? 'tijd' : ''}"><span>Set</span><span>Vorige</span>${cols}<span></span></div>
      ${rows}
      <button class="btn ghost addset" data-a="addSet" data-i="${i}">${icon('plus')} Set</button>
    </section>`;
  }).join('');

  const isLive = mode === 'live';
  const d = new Date(w.start);
  return {
    title: isLive ? 'Training' : 'Bewerken',
    back: isLive ? null : `#/historie/${w.id}`,
    tab: isLive ? 'training' : 'historie',
    actions: isLive ? `<button class="btn primary sm" data-a="finish">Afronden</button>` : `<button class="btn primary sm" data-a="saveEdit">Opslaan</button>`,
    html: `
      <div class="wkhead">
        <input class="wname" data-in="wname" value="${esc(w.name)}" placeholder="Naam van je training" maxlength="40">
        ${isLive ? `<div class="row between muted small"><span>${fmtDate(w.start)}</span><span>${icon('timer')} <span data-elapsed="${w.start}" class="mono"></span></span></div>`
          : `<div class="row gap"><label class="mini">Datum<input type="date" data-in="wdate" value="${dateKey(d)}"></label><label class="mini">Begin<input type="time" data-in="wstart" value="${fmtTime(w.start)}"></label><label class="mini">Duur (min)<input inputmode="numeric" data-in="wdur" value="${Math.round(((w.end || w.start) - w.start) / 60000)}"></label></div>`}
      </div>
      ${items || '<div class="card center"><p class="muted">Voeg je eerste oefening toe.</p></div>'}
      <button class="btn big" data-a="addItem">${icon('plus')} Oefening toevoegen</button>
      <label class="field">Notities<textarea data-in="wnotes" rows="3" placeholder="Hoe ging het? Slaap, energie, pijntjes...">${esc(w.notes || '')}</textarea></label>
      ${isLive ? `<button class="btn danger ghost" data-a="cancelWorkout">Training annuleren</button>` : ''}
    `,
  };
}

function newItem(exId, target) {
  return { exId, note: '', target: target || null, sets: [] };
}
function blankSet() { return { w: null, r: null, t: null, done: false, warm: false }; }

function fillItemFromHistory(it, count) {
  const prev = lastItem(it.exId);
  const n = count || (prev ? prev.item.sets.filter(isWorkSet).length : 3) || 3;
  for (let k = 0; k < n; k++) it.sets.push(blankSet());
}

function startWorkout(name, items, routineId = null) {
  state.active = { id: uid(), name, start: Date.now(), end: null, routineId, notes: '', items };
  save(true);
  go('#/training');
}

// ---------- Oefeningenlijst en kiezer ----------
const exFilter = { q: '', g: 'Alle' };
const exMetric = {};
function matchesEx(ex, q, g) {
  if (g === 'Gedaan') { if (!state.workouts.some((w) => w.items.some((i) => i.exId === ex.id))) return false; }
  else if (g && g !== 'Alle' && ex.group !== g) return false;
  if (!q) return true;
  const n = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return n(ex.name).includes(n(q)) || n(ex.group).includes(n(q));
}
function exerciseList() {
  const list = state.exercises.filter((e) => !e.hidden && matchesEx(e, exFilter.q, exFilter.g)).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  if (!list.length) return `<p class="muted">Niets gevonden. <button class="linkbtn" data-a="newExercise">Maak "${esc(exFilter.q)}" aan</button></p>`;
  const usage = {};
  for (const w of state.workouts) for (const it of w.items) usage[it.exId] = (usage[it.exId] || 0) + 1;
  return `<div class="card flush">${list.map((e) => {
    const u = usage[e.id] ? lastUsed(e.id) : null;
    const best = u ? `laatst ${setLabel(u, e.type)}` : '';
    return `<a class="exrow link" href="#/oefening/${e.id}"><div><strong>${esc(e.name)}</strong><span class="muted small">${esc(e.group)}${usage[e.id] ? ` · ${usage[e.id]}×` : ''}</span></div><span class="muted small">${best}</span></a>`;
  }).join('')}</div>`;
}

function pickExercise(onPick, multi = true) {
  const chosen = [];
  let q = '', g = 'Alle';
  const recent = [];
  for (const w of [...state.workouts].sort((a, b) => b.start - a.start)) for (const it of w.items) if (!recent.includes(it.exId)) recent.push(it.exId);
  const listHtml = () => {
    let list = state.exercises.filter((e) => !e.hidden && matchesEx(e, q, g));
    if (!q && g === 'Alle') {
      const r = recent.slice(0, 8).map(exById).filter(Boolean);
      const rest = list.filter((e) => !r.includes(e)).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
      list = [...r, ...rest];
    } else list.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
    return list.map((e) => `<button class="pickrow ${chosen.includes(e.id) ? 'on' : ''}" data-pick="${e.id}"><span><strong>${esc(e.name)}</strong><small class="muted">${esc(e.group)}${recent.indexOf(e.id) > -1 && recent.indexOf(e.id) < 8 && !q && g === 'Alle' ? ' · recent' : ''}</small></span><i>${icon('check')}</i></button>`).join('')
      || `<p class="muted pad">Niets gevonden.</p>`;
  };
  openSheet(`
    <div class="sheet-head"><h3>Oefening kiezen</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
    <input class="search" type="search" placeholder="Zoeken" id="pickQ" autocomplete="off">
    <div class="chips scroll" id="pickG">${['Alle', ...GROEPEN].map((x) => `<button class="chip-btn ${x === g ? 'on' : ''}" data-g="${x}">${x}</button>`).join('')}</div>
    <div class="picklist" id="pickList">${listHtml()}</div>
    <div class="row gap sheet-foot">
      <button class="btn ghost" id="pickNew">${icon('plus')} Nieuw</button>
      <button class="btn primary grow" id="pickDone" disabled>Toevoegen</button>
    </div>`, (p) => {
    const refresh = () => {
      p.querySelector('#pickList').innerHTML = listHtml();
      const b = p.querySelector('#pickDone');
      b.disabled = !chosen.length;
      b.textContent = chosen.length > 1 ? `${chosen.length} toevoegen` : 'Toevoegen';
    };
    p.querySelector('#pickQ').addEventListener('input', (e) => { q = e.target.value; refresh(); });
    p.querySelector('#pickG').addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      g = b.dataset.g;
      p.querySelectorAll('#pickG .chip-btn').forEach((x) => x.classList.toggle('on', x === b));
      refresh();
    });
    p.querySelector('#pickList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      const id = b.dataset.pick;
      if (!multi) { closeSheet(); onPick([id]); return; }
      const k = chosen.indexOf(id);
      if (k > -1) chosen.splice(k, 1); else chosen.push(id);
      refresh();
    });
    p.querySelector('#pickDone').onclick = () => { closeSheet(); onPick(chosen); };
    p.querySelector('#pickNew').onclick = () => exerciseForm(null, (ex) => onPick([ex.id]), q);
  });
}

function exerciseForm(ex, onSaved, presetName = '') {
  const isNew = !ex;
  openSheet(`
    <div class="sheet-head"><h3>${isNew ? 'Nieuwe oefening' : 'Oefening bewerken'}</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
    <label class="field">Naam<input id="exName" value="${esc(ex ? ex.name : presetName)}" maxlength="50" placeholder="Bijv. Incline cable flyes"></label>
    <label class="field">Spiergroep<select id="exGroup">${GROEPEN.map((g) => `<option ${ex && ex.group === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
    <label class="field">Soort<select id="exType" ${!isNew && state.workouts.some((w) => w.items.some((i) => i.exId === ex.id)) ? 'disabled' : ''}>
      <option value="kg" ${ex && ex.type === 'kg' ? 'selected' : ''}>Gewicht × herhalingen</option>
      <option value="bw" ${ex && ex.type === 'bw' ? 'selected' : ''}>Lichaamsgewicht (+ optioneel extra kg)</option>
      <option value="tijd" ${ex && ex.type === 'tijd' ? 'selected' : ''}>Tijd (seconden)</option>
    </select></label>
    <div class="row gap sheet-foot">
      ${!isNew ? `<button class="btn danger" id="exDel">${icon('trash')}</button>` : ''}
      <button class="btn primary grow" id="exSave">Opslaan</button>
    </div>`, (p) => {
    const nameEl = p.querySelector('#exName');
    setTimeout(() => nameEl.focus(), 250);
    p.querySelector('#exSave').onclick = () => {
      const name = nameEl.value.trim();
      if (!name) { nameEl.focus(); return; }
      const group = p.querySelector('#exGroup').value;
      const type = p.querySelector('#exType').value;
      let saved;
      if (isNew) saved = addExercise(name, group, type);
      else { ex.name = name; ex.group = group; if (!p.querySelector('#exType').disabled) ex.type = type; saved = ex; save(); }
      closeSheet();
      toast(isNew ? 'Oefening toegevoegd' : 'Opgeslagen');
      if (onSaved) onSaved(saved); else render();
    };
    const del = p.querySelector('#exDel');
    if (del) del.onclick = () => {
      const used = state.workouts.some((w) => w.items.some((i) => i.exId === ex.id));
      confirmSheet(used ? 'Deze oefening komt voor in je historie. Hij wordt verborgen uit de lijst, je historie blijft bewaard.' : 'Oefening verwijderen?', used ? 'Verbergen' : 'Verwijderen', () => {
        if (used) ex.hidden = true; else state.exercises = state.exercises.filter((e) => e.id !== ex.id);
        for (const r of state.routines) r.items = r.items.filter((i) => i.exId !== ex.id);
        save();
        go('#/oefeningen');
      });
    };
  });
}

// ---------- Rusttimer ----------
let restTick = null;
let audioCtx = null;
function beep() {
  if (!state.settings.sound) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach((o, i) => {
      const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
      osc.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t + o);
      g.gain.exponentialRampToValueAtTime(0.3, t + o + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o + 0.18);
      osc.connect(g).connect(audioCtx.destination);
      osc.start(t + o); osc.stop(t + o + 0.2);
    });
  } catch { /* geen geluid */ }
}
function startRest(sec = state.settings.rest) {
  if (!state.active) return;
  state.active.restEnd = Date.now() + sec * 1000;
  state.active.restTotal = sec;
  state.active.restNotified = false;
  save();
  runRest();
}
function runRest() {
  clearInterval(restTick);
  const bar = $('#rest');
  const a = state.active;
  if (!a || !a.restEnd) { bar.hidden = true; document.body.classList.remove('resting'); return; }
  bar.hidden = false;
  document.body.classList.add('resting');
  const update = () => {
    const left = Math.round((a.restEnd - Date.now()) / 1000);
    if (left <= 0) {
      if (!a.restNotified) {
        a.restNotified = true;
        beep();
        if (state.settings.vibrate && navigator.vibrate) navigator.vibrate([250, 120, 250]);
        if (document.hidden && 'serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
          navigator.serviceWorker.ready.then((r) => r.showNotification('Rust voorbij ⏱️', { body: 'Tijd voor je volgende set.', tag: 'ijzer-rest', icon: '/icons/icon-192.png', badge: '/icons/badge.png' }));
        }
      }
      a.restEnd = null;
      save();
      bar.hidden = true;
      document.body.classList.remove('resting');
      clearInterval(restTick);
      return;
    }
    $('#restTime').textContent = fmtSec(left).replace(' s', '');
    $('#restFill').style.transform = `scaleX(${Math.max(0, left / (a.restTotal || 1))})`;
  };
  update();
  restTick = setInterval(update, 250);
}

// ---------- Klokken en wake lock ----------
function updateClocks() {
  document.querySelectorAll('[data-elapsed]').forEach((el) => {
    const s = Math.floor((Date.now() - Number(el.dataset.elapsed)) / 1000);
    el.textContent = s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
  });
}
setInterval(updateClocks, 1000);

let wakeLock = null;
async function manageWakeLock() {
  const want = !!state.active && route().name === 'training' && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  manageWakeLock();
  if (document.visibilityState === 'visible') {
    runRest();
    if (['vandaag', 'planning'].includes(route().name)) render();
  }
});

// ---------- Afronden ----------
function finishWorkout() {
  const a = state.active;
  const undone = a.items.reduce((n, it) => n + it.sets.filter((s) => !s.done && (s.w != null || s.r != null || s.t != null)).length, 0);
  const doneSets = workSetCount(a);
  const doIt = () => {
    const w = JSON.parse(JSON.stringify(a));
    w.end = Date.now();
    delete w.restEnd; delete w.restTotal; delete w.restNotified;
    for (const it of w.items) { it.sets = it.sets.filter((s) => s.done); delete it.target; }
    w.items = w.items.filter((it) => it.sets.length);
    if (!w.name) w.name = 'Training';
    state.workouts.push(w);
    // Het gebruikte gewicht onthouden in het schema, zodat het de volgende keer klaarstaat.
    const rt = w.routineId ? routineById(w.routineId) : null;
    if (rt) {
      for (const ri of rt.items) {
        const it = w.items.find((x) => x.exId === ri.exId);
        const work = it ? it.sets.filter(isWorkSet) : [];
        if (work.length) ri.w = Math.max(...work.map((x) => x.w || 0)) || ri.w || null;
      }
    }
    state.active = null;
    save(true);
    runRest();
    sync.markDoneToday();
    if (state.sync.autoBackup) sync.backupNow().catch(() => toast('Reservekopie mislukt, probeer later opnieuw.'));
    go(`#/klaar/${w.id}`);
  };
  if (!doneSets) {
    confirmSheet('Je hebt nog geen sets afgevinkt. Tik op het vinkje naast een set om hem mee te tellen. Toch afsluiten zonder op te slaan?', 'Weggooien', () => { state.active = null; save(true); runRest(); go('#/'); });
    return;
  }
  if (undone) confirmSheet(`${undone} ingevulde ${undone === 1 ? 'set is' : 'sets zijn'} niet afgevinkt en ${undone === 1 ? 'telt' : 'tellen'} niet mee. Afronden?`, 'Afronden', doIt, false);
  else doIt();
}

// ---------- Acties (klikken) ----------
const ACTIONS = {
  closeSheet,
  back: () => { const h = $('#backBtn').dataset.href; if (h) go(h); else history.back(); },
  newMotd: () => { const m = nextMotd(); const el = $('#motd'); if (el) { el.classList.remove('pop'); void el.offsetWidth; el.textContent = m; el.classList.add('pop'); } },
  install: async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; render(); },
  hideIosHint: () => { state.settings.iosHintHidden = true; save(); render(); },

  startEmpty: () => {
    if (state.active) return go('#/training');
    const h = new Date().getHours();
    startWorkout(h < 12 ? 'Ochtendtraining' : h < 18 ? 'Middagtraining' : 'Avondtraining', []);
  },
  startRoutine: (el) => {
    if (state.active) return go('#/training');
    const r = routineById(el.dataset.id);
    if (!r) return ACTIONS.startEmpty();
    const items = r.items.filter((i) => exById(i.exId)).map((i) => {
      const it = newItem(i.exId, { sets: i.sets, reps: Number(i.reps) || null, w: i.w ?? null });
      it.note = i.note || '';
      fillItemFromHistory(it, i.sets);
      return it;
    });
    startWorkout(r.name, items, r.id);
  },
  repeatWorkout: (el) => {
    const w = state.workouts.find((x) => x.id === el.dataset.id);
    if (!w || state.active) return;
    const items = w.items.map((it) => { const n = newItem(it.exId); fillItemFromHistory(n, it.sets.filter(isWorkSet).length); return n; });
    startWorkout(w.name, items, w.routineId);
  },
  finish: finishWorkout,
  cancelWorkout: () => confirmSheet('Training annuleren? Alles van deze training wordt weggegooid.', 'Weggooien', () => { state.active = null; save(true); runRest(); go('#/'); }),

  addItem: () => pickExercise((ids) => {
    const w = target();
    for (const id of ids) { const it = newItem(id); fillItemFromHistory(it); w.items.push(it); }
    save(); render();
    setTimeout(() => document.getElementById(`ex-${w.items.length - ids.length}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }),
  addSet: (el) => {
    const w = target(); const it = w.items[el.dataset.i];
    it.sets.push(blankSet()); save(); render();
  },
  toggleSet: (el) => {
    const w = target(); const it = w.items[el.dataset.i]; const s = it.sets[el.dataset.j];
    const ex = exById(it.exId) || { type: 'kg' };
    if (!s.done) {
      // Lege velden vullen met de suggestie (placeholder).
      const row = el.closest('.setrow');
      row.querySelectorAll('input').forEach((inp) => { if (inp.value === '' && inp.placeholder && inp.placeholder !== '+0') s[inp.dataset.f] = num(inp.placeholder); });
      if (ex.type === 'tijd' ? !s.t : !s.r) { toast(ex.type === 'tijd' ? 'Vul het aantal seconden in' : 'Vul het aantal herhalingen in'); row.querySelector(ex.type === 'tijd' ? '[data-f="t"]' : '[data-f="r"]').focus(); return; }
      if (ex.type === 'kg' && s.w == null) s.w = 0;
      s.done = true;
      if (navigator.vibrate && state.settings.vibrate) navigator.vibrate(30);
      if (route().name === 'training' && state.settings.autoRest && !s.warm) startRest();
    } else s.done = false;
    save(); render();
  },
  usePrev: (el) => {
    const w = target(); const it = w.items[el.dataset.i]; const s = it.sets[el.dataset.j];
    const prev = lastItem(it.exId, w.id);
    const ps = prev ? prev.item.sets.filter(isWorkSet) : [];
    const workIdx = it.sets.slice(0, Number(el.dataset.j) + 1).filter((x) => !x.warm).length - 1;
    const p = ps[workIdx];
    if (!p || s.warm) return;
    s.w = p.w; s.r = p.r; s.t = p.t; save(); render();
  },
  setMenu: (el) => {
    const w = target(); const i = Number(el.dataset.i), j = Number(el.dataset.j);
    const it = w.items[i]; const s = it.sets[j]; const ex = exById(it.exId) || { type: 'kg' };
    const step = state.settings.step;
    openSheet(`
      <div class="sheet-head"><h3>Set ${s.warm ? '(opwarmset)' : j + 1}</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
      ${ex.type !== 'tijd' ? `<div class="stepper"><span>Gewicht</span><button class="btn" data-step="-1">−${fmtKg(step)}</button><b id="stW">${fmtKg(s.w ?? 0)} kg</b><button class="btn" data-step="1">+${fmtKg(step)}</button></div>` : ''}
      <button class="btn grow" id="smWarm">${s.warm ? 'Maak er een gewone set van' : 'Markeer als opwarmset'}</button>
      <button class="btn grow" id="smDup">Set dupliceren</button>
      ${route().name === 'training' ? `<button class="btn grow" id="smRest">${icon('timer')} Rusttimer starten</button>` : ''}
      <button class="btn danger grow" id="smDel">${icon('trash')} Set verwijderen</button>`, (p) => {
      p.querySelectorAll('[data-step]').forEach((b) => b.onclick = () => {
        s.w = Math.max(0, Math.round(((s.w ?? 0) + Number(b.dataset.step) * step) * 100) / 100);
        p.querySelector('#stW').textContent = `${fmtKg(s.w)} kg`;
        save();
      });
      sheetClose = () => { save(); render(); };
      p.querySelector('#smWarm').onclick = () => { s.warm = !s.warm; closeSheet(); };
      p.querySelector('#smDup').onclick = () => { it.sets.splice(j + 1, 0, { ...s, done: false }); closeSheet(); };
      p.querySelector('#smDel').onclick = () => { it.sets.splice(j, 1); closeSheet(); };
      const rest = p.querySelector('#smRest');
      if (rest) rest.onclick = () => { closeSheet(); startRest(); };
    });
  },
  itemMenu: (el) => {
    const w = target(); const i = Number(el.dataset.i); const it = w.items[i]; const ex = exById(it.exId) || { type: 'kg', name: '' };
    const heaviest = Math.max(0, ...it.sets.map((s) => s.w || 0));
    openSheet(`
      <div class="sheet-head"><h3>${esc(ex.name)}</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
      <label class="field">Notitie<input id="imNote" value="${esc(it.note)}" placeholder="Bijv. stoel stand 4, smalle grip" maxlength="120"></label>
      ${ex.type === 'kg' ? `<div class="plates"><div class="row between"><strong>Schijven per kant</strong><span class="muted small">stang ${fmtKg(state.settings.bar)} kg</span></div>
        <div class="row gap center-y"><input id="plW" inputmode="decimal" value="${heaviest || ''}" placeholder="Totaal kg"><div id="plOut" class="plate-out"></div></div></div>` : ''}
      <div class="row gap">
        <button class="btn grow" id="imUp" ${i === 0 ? 'disabled' : ''}>${icon('up')} Omhoog</button>
        <button class="btn grow" id="imDown" ${i === w.items.length - 1 ? 'disabled' : ''}>${icon('down')} Omlaag</button>
      </div>
      <button class="btn grow" id="imSwap">${icon('repeat')} Vervangen door andere oefening</button>
      <button class="btn danger grow" id="imDel">${icon('trash')} Oefening verwijderen</button>`, (p) => {
      sheetClose = () => { it.note = p.querySelector('#imNote').value.trim(); save(); render(); };
      const pl = p.querySelector('#plW');
      const showPlates = () => {
        const v = num(pl.value); const out = p.querySelector('#plOut');
        if (!v) { out.innerHTML = '<span class="muted small">Vul een gewicht in</span>'; return; }
        const r = plates(v, state.settings.bar);
        out.innerHTML = !r ? '<span class="muted small">Lichter dan de stang</span>' : (r.plates.length ? r.plates.map((x) => `<span class="plate p${String(x).replace('.', '_')}">${fmtKg(x)}</span>`).join('') : '<span class="muted small">Alleen de stang</span>') + (r.rest ? `<span class="muted small"> (${fmtKg(r.rest)} kg kan niet)</span>` : '');
      };
      if (pl) { pl.addEventListener('input', showPlates); showPlates(); }
      const move = (d) => { const [x] = w.items.splice(i, 1); w.items.splice(i + d, 0, x); closeSheet(); };
      p.querySelector('#imUp').onclick = () => move(-1);
      p.querySelector('#imDown').onclick = () => move(1);
      p.querySelector('#imSwap').onclick = () => { sheetClose = null; it.note = p.querySelector('#imNote').value.trim(); pickExercise(([id]) => { it.exId = id; save(); render(); }, false); };
      p.querySelector('#imDel').onclick = () => { sheetClose = null; closeSheet(); confirmSheet(`${ex.name} uit deze training verwijderen?`, 'Verwijderen', () => { w.items.splice(i, 1); save(); render(); }); };
    });
  },
  saveEdit: () => {
    const w = editDraft;
    for (const it of w.items) it.sets = it.sets.filter((s) => s.done || s.w != null || s.r != null || s.t != null).map((s) => ({ ...s, done: true }));
    w.items = w.items.filter((it) => it.sets.length);
    const idx = state.workouts.findIndex((x) => x.id === w.id);
    if (idx > -1) state.workouts[idx] = w;
    editDraft = null;
    save(true);
    toast('Training opgeslagen');
    go(`#/historie/${w.id}`);
  },
  deleteWorkout: (el) => confirmSheet('Deze training definitief verwijderen?', 'Verwijderen', () => {
    state.workouts = state.workouts.filter((w) => w.id !== el.dataset.id);
    save(true); toast('Training verwijderd'); go('#/historie');
  }),
  calNav: (el) => {
    let { y, m } = calMonth; m += Number(el.dataset.d);
    if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
    calMonth = { y, m }; render();
  },

  exGroup: (el) => { exFilter.g = el.dataset.g; render(); },
  exMetric: (el) => { exMetric[el.dataset.type] = el.dataset.m; render(); },
  newExercise: () => exerciseForm(null, (ex) => go(`#/oefening/${ex.id}`), exFilter.q),
  editExercise: (el) => exerciseForm(exById(el.dataset.id)),

  newRoutine: () => {
    const r = { id: uid(), name: `Schema ${state.routines.length + 1}`, items: [] };
    state.routines.push(r); save(); go(`#/schema/${r.id}`);
  },
  rAdd: () => pickExercise((ids) => {
    const r = routineById(route().id);
    for (const id of ids) r.items.push({ exId: id, sets: 3, reps: exById(id)?.type === 'tijd' ? 60 : 10 });
    save(); render();
  }),
  rMove: (el) => {
    const r = routineById(route().id); const i = Number(el.dataset.i), d = Number(el.dataset.d);
    const [x] = r.items.splice(i, 1); r.items.splice(i + d, 0, x); save(); render();
  },
  rRemove: (el) => { const r = routineById(route().id); r.items.splice(Number(el.dataset.i), 1); save(); render(); },
  rDelete: () => {
    const r = routineById(route().id);
    confirmSheet(`Schema "${r.name}" verwijderen? Je historie blijft bewaard.`, 'Verwijderen', () => {
      state.routines = state.routines.filter((x) => x.id !== r.id);
      for (const d of Object.values(state.schedule.days)) if (d.routineId === r.id) d.routineId = null;
      save(true); sync.syncSchedule(); go('#/schemas');
    });
  },

  enablePush: async (el) => {
    el.disabled = true; el.textContent = 'Bezig...';
    try {
      await sync.enablePush();
      toast('Meldingen staan aan 🎉');
      render();
      if (plannedPerWeek() === 0) toast('Kies nu je trainingsdagen hierboven');
    } catch (e) {
      openSheet(`<div class="sheet-head"><h3>Meldingen aanzetten lukte niet</h3></div><p class="sheet-text">${esc(e.message)}</p><button class="btn primary" data-a="closeSheet">Oké</button>`);
      render();
    }
  },
  disablePush: async () => { await sync.disablePush(); toast('Meldingen staan uit'); render(); },
  testPush: async (el) => {
    el.disabled = true;
    try { await sync.testPush(); toast('Testmelding verstuurd. Hij komt binnen een paar seconden binnen.'); }
    catch (e) { toast(e.message); }
    el.disabled = false;
  },

  backupNow: async (el) => {
    el.disabled = true;
    try { await sync.backupNow(); toast('Reservekopie gemaakt'); render(); } catch (e) { toast(e.message); el.disabled = false; }
  },
  showCode: () => {
    const code = sync.secret();
    openSheet(`<div class="sheet-head"><h3>Jouw sync-code</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
      <p class="muted small">Met deze code zet je je reservekopie terug op een ander toestel. Bewaar hem goed (bijvoorbeeld in je wachtwoordmanager) en deel hem met niemand: wie de code heeft, kan je trainingsdata lezen.</p>
      <code class="code">${esc(code)}</code>
      <button class="btn primary" id="copyCode">Kopiëren</button>`, (p) => {
      p.querySelector('#copyCode').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('Gekopieerd'); } catch { toast('Kopiëren lukte niet, selecteer de code handmatig'); } };
    });
  },
  restore: () => {
    openSheet(`<div class="sheet-head"><h3>Reservekopie terugzetten</h3><button class="icon-btn sm" data-a="closeSheet" aria-label="Sluiten">${icon('x')}</button></div>
      <p class="muted small">Vul de sync-code in van het toestel waar je de kopie hebt gemaakt. Let op: alle data op dit toestel wordt vervangen door de kopie.</p>
      <label class="field">Sync-code<input id="rsCode" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <button class="btn primary" id="rsGo">Terugzetten</button>`, (p) => {
      p.querySelector('#rsGo').onclick = async (e) => {
        e.target.disabled = true;
        try { await sync.restoreFrom(p.querySelector('#rsCode').value); closeSheet(); toast('Teruggezet'); go('#/'); }
        catch (err) { toast(err.message); e.target.disabled = false; }
      };
    });
  },
  exportJson: () => {
    const copy = { ...state, sync: { autoBackup: state.sync.autoBackup } };
    download(`ijzer-${dateKey()}.json`, JSON.stringify(copy, null, 1), 'application/json');
  },
  exportCsv: () => {
    const rows = [['datum', 'begin', 'training', 'oefening', 'spiergroep', 'set', 'opwarmset', 'kg', 'herhalingen', 'seconden']];
    for (const w of [...state.workouts].sort((a, b) => a.start - b.start)) {
      for (const it of w.items) {
        const ex = exById(it.exId);
        it.sets.forEach((s, j) => rows.push([dateKey(w.start), fmtTime(w.start), w.name, ex ? ex.name : it.exId, ex ? ex.group : '', j + 1, s.warm ? 'ja' : 'nee', s.w ?? '', s.r ?? '', s.t ?? '']));
      }
    }
    const csv = rows.map((r) => r.map((c) => { const v = String(c).replace('.', ','); return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(';')).join('\r\n');
    download(`ijzer-${dateKey()}.csv`, '﻿' + csv, 'text/csv');
  },
  wipe: () => confirmSheet('Echt alle trainingen, schema\'s en instellingen op dit toestel wissen? Dit kan niet ongedaan worden gemaakt (behalve met een export of reservekopie).', 'Alles wissen', async () => {
    if (state.sync.pushOn) await sync.disablePush();
    wipe();
    location.href = '/';
  }),
};

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.a];
  if (!fn) return;
  e.preventDefault();
  fn(el, e);
});

// ---------- Invoer (zonder opnieuw te tekenen, zodat de focus blijft) ----------
const INPUTS = {
  set: (el) => {
    const w = target(); const s = w.items[el.dataset.i].sets[el.dataset.j];
    s[el.dataset.f] = num(el.value);
    save();
  },
  wname: (el) => { target().name = el.value; save(); },
  wnotes: (el) => { target().notes = el.value; save(); },
  wdate: (el) => {
    const w = target(); if (!el.value) return;
    const dur = (w.end || w.start) - w.start; const d = new Date(w.start); const [y, m, day] = el.value.split('-').map(Number);
    d.setFullYear(y, m - 1, day); w.start = d.getTime(); w.end = w.start + dur;
  },
  wstart: (el) => {
    const w = target(); if (!el.value) return;
    const dur = (w.end || w.start) - w.start; const d = new Date(w.start); const [h, m] = el.value.split(':').map(Number);
    d.setHours(h, m); w.start = d.getTime(); w.end = w.start + dur;
  },
  wdur: (el) => { const w = target(); const m = num(el.value); if (m != null && m >= 0) w.end = w.start + m * 60000; },
  exq: (el) => { exFilter.q = el.value; $('#exList').innerHTML = exerciseList(); },
  rName: (el) => { routineById(route().id).name = el.value || 'Schema'; save(); sync.syncSchedule(); },
  rSets: (el) => { const n = Math.round(num(el.value)); if (n > 0 && n < 21) { routineById(route().id).items[el.dataset.i].sets = n; save(); } },
  rNote: (el) => { routineById(route().id).items[el.dataset.i].note = el.value.trim(); save(); },
  rW: (el) => { const n = num(el.value); routineById(route().id).items[el.dataset.i].w = n != null && n >= 0 ? n : null; save(); },
  rReps: (el) => { const n = num(el.value); if (n > 0) { routineById(route().id).items[el.dataset.i].reps = n; save(); } },
};
const CHANGES = {
  dayOn: (el) => { state.schedule.days[el.dataset.d].on = el.checked; scheduleChanged(); },
  dayTime: (el) => { if (el.value) { state.schedule.days[el.dataset.d].time = el.value; scheduleChanged(false); } },
  dayRoutine: (el) => { state.schedule.days[el.dataset.d].routineId = el.value || null; scheduleChanged(false); },
  remindOn: (el) => { state.schedule.remindOn = el.checked; scheduleChanged(); },
  remindAt: (el) => { if (el.value) { state.schedule.remindAt = el.value; scheduleChanged(false); } },
  preOn: (el) => { state.schedule.preOn = el.checked; scheduleChanged(); },
  preMin: (el) => { state.schedule.preMin = Number(el.value); scheduleChanged(false); },
  setting: (el) => { state.settings[el.dataset.k] = Number(el.value); save(); toast('Opgeslagen'); },
  settingBool: (el) => { state.settings[el.dataset.k] = el.checked; save(); },
  autoBackup: (el) => { state.sync.autoBackup = el.checked; save(); if (el.checked) sync.backupNow().then(() => { toast('Reservekopie gemaakt'); render(); }).catch((e) => toast(e.message)); },
  importFile: async (el) => {
    const f = el.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || !Array.isArray(data.workouts)) throw new Error('Dit is geen IJzer-export.');
      confirmSheet(`Import bevat ${data.workouts.length} trainingen. Alle huidige data op dit toestel wordt vervangen. Doorgaan?`, 'Importeren', () => {
        data.sync = { ...state.sync, autoBackup: !!(data.sync && data.sync.autoBackup) };
        replaceState(data); sync.syncSchedule(0); toast('Geïmporteerd'); go('#/');
      }, false);
    } catch (e) { toast('Importeren mislukt: ' + e.message); }
    el.value = '';
  },
  wdate: (el) => INPUTS.wdate(el),
  wstart: (el) => INPUTS.wstart(el),
};
function scheduleChanged(rerender = true) {
  save(true);
  sync.syncSchedule();
  if (rerender) render();
}
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-in]');
  if (el && INPUTS[el.dataset.in]) INPUTS[el.dataset.in](el);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-in]');
  if (el && CHANGES[el.dataset.in]) CHANGES[el.dataset.in](el);
});
// Enter in een set-veld springt naar het volgende veld.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches('.setrow input')) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('.setrow input')];
  const next = all[all.indexOf(e.target) + 1];
  if (next) next.focus(); else e.target.blur();
});

// ---------- Opstarten ----------
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (route().name === 'vandaag') render(); });
addEventListener('appinstalled', () => { installPrompt = null; toast('IJzer is geïnstalleerd'); });

$('#restMinus').onclick = () => { const a = state.active; if (a && a.restEnd) { a.restEnd -= 15000; a.restTotal = Math.max(1, (a.restTotal || 0) - 15); save(); runRest(); } };
$('#restPlus').onclick = () => { const a = state.active; if (a && a.restEnd) { a.restEnd += 15000; a.restTotal = (a.restTotal || 0) + 15; save(); runRest(); } };
$('#restSkip').onclick = () => { if (state.active) { state.active.restEnd = null; save(); } runRest(); };

function boot() {
  // Geopend via een melding? Toon dan precies dat motivatiebericht als bericht van de dag.
  const params = new URLSearchParams(location.search);
  const m = params.get('motivatie');
  if (m != null && MOTIVATIE[Number(m)]) { state.motd = { date: dateKey(), idx: Number(m) }; save(true); }
  if (location.search) history.replaceState(null, '', '/' + location.hash);

  addEventListener('hashchange', render);
  render();
  runRest();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(() => sync.syncSchedule(1500)).catch((e) => console.warn('Service worker niet geregistreerd', e));
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'motivatie' && MOTIVATIE[e.data.idx]) {
        state.motd = { date: dateKey(), idx: e.data.idx }; save(true);
        if (route().name === 'vandaag') render(); else if (!state.active) go('#/');
      }
      if (e.data && e.data.type === 'goto') go(e.data.hash);
    });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// Andere tabbladen of de import kunnen de data veranderen.
addEventListener('storage', (e) => { if (e.key === 'ijzer.v1') location.reload(); });
boot();
