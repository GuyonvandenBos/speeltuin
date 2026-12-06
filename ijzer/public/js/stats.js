// Berekeningen: records, geschatte 1RM, volume, weken en streaks.
import { state, exById } from './store.js';

export const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export const DAGEN_KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
export const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

export const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const fmtDate = (ms) => { const d = new Date(ms); return `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}`; };
export const fmtShort = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MAANDEN[d.getMonth()].slice(0, 3)}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function fmtDuration(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} u ${pad(m % 60)} min`;
}
export function fmtSec(s) {
  s = Math.max(0, Math.round(s));
  return s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s} s`;
}
export const fmtKg = (n) => (n == null ? '' : (Math.round(n * 100) / 100).toLocaleString('nl-NL'));
export function fmtVolume(kg) {
  return kg >= 10000 ? `${(kg / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} ton` : `${Math.round(kg).toLocaleString('nl-NL')} kg`;
}

// Geschatte 1RM (Epley). Boven de 12 herhalingen is de schatting onbetrouwbaar, dan niet meetellen.
export function e1rm(w, r) {
  if (!w || !r || r > 12) return 0;
  return r === 1 ? w : w * (1 + r / 30);
}

export const isWorkSet = (s) => s.done && !s.warm;

export function setVolume(s, type) {
  if (!isWorkSet(s)) return 0;
  if (type === 'kg') return (s.w || 0) * (s.r || 0);
  if (type === 'bw') return (s.w || 0) * (s.r || 0); // alleen extra gewicht telt
  return 0;
}

export function workoutVolume(w) {
  let v = 0;
  for (const it of w.items) {
    const ex = exById(it.exId);
    for (const s of it.sets) v += setVolume(s, ex ? ex.type : 'kg');
  }
  return v;
}

export const workSetCount = (w) => w.items.reduce((n, it) => n + it.sets.filter(isWorkSet).length, 0);

// Samenvatting van één oefening in één training.
export function itemSummary(it, type) {
  const sets = it.sets.filter(isWorkSet);
  if (!sets.length) return null;
  let maxW = 0, best1 = 0, maxR = 0, maxT = 0, vol = 0, bestSet = null;
  for (const s of sets) {
    const w = s.w || 0, r = s.r || 0;
    if (w > maxW || (w === maxW && r > (bestSet?.r || 0))) { maxW = w; bestSet = s; }
    best1 = Math.max(best1, e1rm(w, r));
    maxR = Math.max(maxR, r);
    maxT = Math.max(maxT, s.t || 0);
    vol += setVolume(s, type);
  }
  return { maxW, best1, maxR, maxT, vol, bestSet, sets: sets.length };
}

// Alle trainingen met deze oefening, oud naar nieuw.
export function exerciseHistory(exId, workouts = state.workouts) {
  const ex = exById(exId);
  const type = ex ? ex.type : 'kg';
  const out = [];
  for (const w of [...workouts].sort((a, b) => a.start - b.start)) {
    for (const it of w.items) {
      if (it.exId !== exId) continue;
      const sum = itemSummary(it, type);
      if (sum) out.push({ workout: w, item: it, ...sum });
    }
  }
  return out;
}

export function records(exId, workouts = state.workouts) {
  const h = exerciseHistory(exId, workouts);
  const r = { maxW: 0, best1: 0, maxR: 0, maxT: 0, vol: 0, count: h.length };
  for (const e of h) {
    r.maxW = Math.max(r.maxW, e.maxW);
    r.best1 = Math.max(r.best1, e.best1);
    r.maxR = Math.max(r.maxR, e.maxR);
    r.maxT = Math.max(r.maxT, e.maxT);
    r.vol = Math.max(r.vol, e.vol);
  }
  return r;
}

// Nieuwe records in een training ten opzichte van alles daarvoor.
export function findPRs(workout) {
  const before = state.workouts.filter((w) => w.id !== workout.id && w.start < workout.start);
  const prs = [];
  for (const it of workout.items) {
    const ex = exById(it.exId);
    if (!ex) continue;
    const sum = itemSummary(it, ex.type);
    if (!sum) continue;
    const old = records(it.exId, before);
    if (!old.count) continue; // eerste keer telt niet als record
    if (ex.type === 'kg' || (ex.type === 'bw' && sum.maxW > 0)) {
      if (sum.maxW > old.maxW) prs.push({ ex, kind: 'Zwaarste gewicht', value: `${fmtKg(sum.maxW)} kg` });
      else if (sum.best1 > old.best1 + 0.01) prs.push({ ex, kind: 'Geschatte 1RM', value: `${fmtKg(Math.round(sum.best1 * 10) / 10)} kg` });
      if (sum.vol > old.vol) prs.push({ ex, kind: 'Meeste volume', value: fmtVolume(sum.vol) });
    }
    if (ex.type === 'bw' && sum.maxW === 0 && sum.maxR > old.maxR) prs.push({ ex, kind: 'Meeste herhalingen', value: `${sum.maxR}×` });
    if (ex.type === 'tijd' && sum.maxT > old.maxT) prs.push({ ex, kind: 'Langste tijd', value: fmtSec(sum.maxT) });
  }
  return prs;
}

// Maandag als begin van de week.
export function weekStart(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export const plannedPerWeek = () => Object.values(state.schedule.days).filter((d) => d.on).length;

export function weekCounts(weeks = 12) {
  const now = weekStart(Date.now());
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(now); start.setDate(start.getDate() - i * 7);
    const s = start.getTime();
    const end = new Date(s); end.setDate(end.getDate() + 7);
    const ws = state.workouts.filter((w) => w.start >= s && w.start < end.getTime());
    out.push({ start: s, count: new Set(ws.map((w) => dateKey(w.start))).size, volume: ws.reduce((v, w) => v + workoutVolume(w), 0) });
  }
  return out;
}

// Aantal weken op rij dat het weekdoel (geplande dagen, minimaal 1) gehaald is.
export function weekStreak() {
  const goal = Math.max(1, plannedPerWeek());
  const weeks = weekCounts(104);
  let streak = 0;
  const cur = weeks[weeks.length - 1];
  for (let i = weeks.length - 2; i >= 0; i--) {
    if (weeks[i].count >= goal) streak++;
    else break;
  }
  if (cur.count >= goal) streak++;
  return { streak, goal, thisWeek: cur.count };
}

export const trainedOn = (key) => state.workouts.some((w) => dateKey(w.start) === key);

export function nextTraining(from = new Date()) {
  const days = state.schedule.days;
  for (let i = 0; i < 8; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i);
    const day = days[d.getDay()];
    if (!day || !day.on) continue;
    const [h, m] = day.time.split(':').map(Number);
    const at = new Date(d); at.setHours(h, m, 0, 0);
    if (i === 0 && trainedOn(dateKey(d))) continue;
    return { date: d, at, day, offset: i };
  }
  return null;
}

// Wat deed je de vorige keer bij deze oefening (voor hints tijdens de training)?
export function lastItem(exId, excludeWorkoutId) {
  const ws = [...state.workouts].sort((a, b) => b.start - a.start);
  for (const w of ws) {
    if (w.id === excludeWorkoutId) continue;
    const it = w.items.find((i) => i.exId === exId && i.sets.some(isWorkSet));
    if (it) return { workout: w, item: it };
  }
  return null;
}

// Laatst gebruikt: zwaarste werkset van de laatste training met deze oefening.
export function lastUsed(exId) {
  const li = lastItem(exId);
  if (!li) return null;
  let best = null;
  for (const s of li.item.sets.filter(isWorkSet)) if (!best || (s.w || 0) > (best.w || 0) || ((s.w || 0) === (best.w || 0) && (s.r || 0) > (best.r || 0))) best = s;
  return best ? { ...best, date: li.workout.start } : null;
}

// "3×10 · 60 kg" voor een schema-onderdeel: het laatst gebruikte gewicht, anders het gewicht in het schema.
export function planLabel(item, type) {
  const used = lastUsed(item.exId);
  const reps = type === 'tijd' ? `${item.sets}×${item.reps} s` : `${item.sets}×${item.reps}`;
  const w = used && used.w ? used.w : item.w;
  if (type === 'tijd' || !w) return reps;
  return `${reps} · ${type === 'bw' ? '+' : ''}${fmtKg(w)} kg`;
}

export function setLabel(s, type) {
  if (type === 'tijd') return fmtSec(s.t || 0) + (s.w ? ` @ ${fmtKg(s.w)} kg` : '');
  if (type === 'bw') return `${s.r || 0}×${s.w ? ` +${fmtKg(s.w)} kg` : ''}`;
  return `${fmtKg(s.w || 0)} kg × ${s.r || 0}`;
}

// Schijven per kant voor een gewicht op een stang.
export function plates(total, bar = 20) {
  const sizes = [25, 20, 15, 10, 5, 2.5, 1.25];
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of sizes) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return { plates: out, rest: Math.round(side * 2 * 100) / 100 };
}
