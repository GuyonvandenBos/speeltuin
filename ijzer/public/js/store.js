// Alle data van de app staat lokaal op het apparaat (localStorage).
// Optioneel gaat er een reservekopie naar de server (zie sync.js).

const KEY = 'ijzer.v1';

export const GROEPEN = ['Borst', 'Rug', 'Benen', 'Billen', 'Schouders', 'Biceps', 'Triceps', 'Core', 'Kuiten', 'Onderarmen', 'Cardio', 'Overig'];

// type: kg = gewicht x herhalingen, bw = lichaamsgewicht (+ optioneel extra kg), tijd = seconden
const STANDAARD = [
  ['Bankdrukken (barbell)', 'Borst', 'kg'],
  ['Bankdrukken (dumbbells)', 'Borst', 'kg'],
  ['Schuin bankdrukken (barbell)', 'Borst', 'kg'],
  ['Schuin bankdrukken (dumbbells)', 'Borst', 'kg'],
  ['Dumbbell flyes', 'Borst', 'kg'],
  ['Cable crossover', 'Borst', 'kg'],
  ['Chest press (machine)', 'Borst', 'kg'],
  ['Pec deck', 'Borst', 'kg'],
  ['Push-ups', 'Borst', 'bw'],
  ['Dips', 'Triceps', 'bw'],
  ['Deadlift', 'Rug', 'kg'],
  ['Pull-ups', 'Rug', 'bw'],
  ['Chin-ups', 'Rug', 'bw'],
  ['Lat pulldown', 'Rug', 'kg'],
  ['Barbell row', 'Rug', 'kg'],
  ['Dumbbell row', 'Rug', 'kg'],
  ['Seated cable row', 'Rug', 'kg'],
  ['T-bar row', 'Rug', 'kg'],
  ['Face pulls', 'Schouders', 'kg'],
  ['Hyperextensions', 'Rug', 'bw'],
  ['Shrugs', 'Rug', 'kg'],
  ['Squat (barbell)', 'Benen', 'kg'],
  ['Front squat', 'Benen', 'kg'],
  ['Goblet squat', 'Benen', 'kg'],
  ['Leg press', 'Benen', 'kg'],
  ['Hack squat', 'Benen', 'kg'],
  ['Bulgarian split squat', 'Benen', 'kg'],
  ['Lunges', 'Benen', 'kg'],
  ['Leg extension', 'Benen', 'kg'],
  ['Leg curl (liggend)', 'Benen', 'kg'],
  ['Leg curl (zittend)', 'Benen', 'kg'],
  ['Roemeense deadlift', 'Benen', 'kg'],
  ['Hip thrust', 'Billen', 'kg'],
  ['Glute bridge', 'Billen', 'bw'],
  ['Abductor (machine)', 'Billen', 'kg'],
  ['Adductor (machine)', 'Benen', 'kg'],
  ['Calf raises (staand)', 'Kuiten', 'kg'],
  ['Calf raises (zittend)', 'Kuiten', 'kg'],
  ['Overhead press (barbell)', 'Schouders', 'kg'],
  ['Shoulder press (dumbbells)', 'Schouders', 'kg'],
  ['Shoulder press (machine)', 'Schouders', 'kg'],
  ['Arnold press', 'Schouders', 'kg'],
  ['Lateral raises', 'Schouders', 'kg'],
  ['Cable lateral raises', 'Schouders', 'kg'],
  ['Front raises', 'Schouders', 'kg'],
  ['Reverse flyes', 'Schouders', 'kg'],
  ['Upright row', 'Schouders', 'kg'],
  ['Barbell curl', 'Biceps', 'kg'],
  ['Dumbbell curl', 'Biceps', 'kg'],
  ['Hammer curl', 'Biceps', 'kg'],
  ['Preacher curl', 'Biceps', 'kg'],
  ['Cable curl', 'Biceps', 'kg'],
  ['Incline dumbbell curl', 'Biceps', 'kg'],
  ['Triceps pushdown', 'Triceps', 'kg'],
  ['Overhead triceps extension', 'Triceps', 'kg'],
  ['Skull crushers', 'Triceps', 'kg'],
  ['Close-grip bankdrukken', 'Triceps', 'kg'],
  ['Wrist curls', 'Onderarmen', 'kg'],
  ["Farmer's walk", 'Onderarmen', 'kg'],
  ['Plank', 'Core', 'tijd'],
  ['Zijplank', 'Core', 'tijd'],
  ['Crunches', 'Core', 'bw'],
  ['Hanging leg raises', 'Core', 'bw'],
  ['Cable crunch', 'Core', 'kg'],
  ['Russian twists', 'Core', 'bw'],
  ['Ab wheel', 'Core', 'bw'],
  ['Roeien (ergometer)', 'Cardio', 'tijd'],
  ['Loopband', 'Cardio', 'tijd'],
  ['Fietsen', 'Cardio', 'tijd'],
  ['Touwtjespringen', 'Cardio', 'tijd'],
];

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function defaultRoutines() {
  const r = (name, list) => ({ id: uid(), name, items: list.map(([ex, sets, reps]) => ({ exId: slug(ex), sets, reps })) });
  return [
    r('Push', [['Bankdrukken (barbell)', 4, 8], ['Schuin bankdrukken (dumbbells)', 3, 10], ['Shoulder press (dumbbells)', 3, 10], ['Lateral raises', 3, 15], ['Triceps pushdown', 3, 12]]),
    r('Pull', [['Deadlift', 3, 5], ['Pull-ups', 3, 8], ['Barbell row', 3, 10], ['Face pulls', 3, 15], ['Dumbbell curl', 3, 12]]),
    r('Benen', [['Squat (barbell)', 4, 8], ['Roemeense deadlift', 3, 10], ['Leg press', 3, 12], ['Leg curl (liggend)', 3, 12], ['Calf raises (staand)', 4, 15]]),
  ];
}

export function defaultState() {
  const days = {};
  for (let d = 0; d < 7; d++) days[d] = { on: false, time: '18:00', routineId: null };
  return {
    v: 1,
    exercises: STANDAARD.map(([name, group, type]) => ({ id: slug(name), name, group, type, custom: false })),
    workouts: [],
    routines: defaultRoutines(),
    schedule: { days, remindOn: true, remindAt: '08:00', preOn: true, preMin: 60 },
    settings: { rest: 90, step: 2.5, sound: true, vibrate: true, autoRest: true, bar: 20 },
    active: null,
    deck: null,
    motd: null,
    sync: { secret: null, device: null, pushOn: false, autoBackup: false, lastBackup: null },
    created: Date.now(),
  };
}

// Vult ontbrekende velden aan (voor oudere data of een import).
export function migrate(data) {
  const base = defaultState();
  if (!data || typeof data !== 'object') return base;
  const s = { ...base, ...data };
  s.settings = { ...base.settings, ...(data.settings || {}) };
  s.sync = { ...base.sync, ...(data.sync || {}) };
  s.schedule = { ...base.schedule, ...(data.schedule || {}) };
  s.schedule.days = { ...base.schedule.days, ...((data.schedule && data.schedule.days) || {}) };
  if (!Array.isArray(s.exercises)) s.exercises = base.exercises;
  // Nieuwe standaardoefeningen toevoegen zonder eigen werk te overschrijven.
  const have = new Set(s.exercises.map((e) => e.id));
  for (const e of base.exercises) if (!have.has(e.id)) s.exercises.push(e);
  if (!Array.isArray(s.workouts)) s.workouts = [];
  if (!Array.isArray(s.routines)) s.routines = [];
  return s;
}

export let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : defaultState();
  } catch {
    return defaultState();
  }
}

let timer = null;
let wiped = false;
export function wipe() { wiped = true; clearTimeout(timer); localStorage.removeItem(KEY); }
const listeners = new Set();
export function onSave(fn) { listeners.add(fn); }

export function save(now = false) {
  clearTimeout(timer);
  const write = () => {
    if (wiped) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      alert('Opslaan mislukt: het geheugen van je browser is vol. Maak een export via Instellingen.');
    }
    listeners.forEach((fn) => fn());
  };
  if (now) write(); else timer = setTimeout(write, 250);
}

export function replaceState(next) {
  state = migrate(next);
  save(true);
}

addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
addEventListener('pagehide', () => save(true));

export const exById = (id) => state.exercises.find((e) => e.id === id);
export const routineById = (id) => state.routines.find((r) => r.id === id);

export function addExercise(name, group, type) {
  let id = slug(name) || uid();
  if (exById(id)) id = id + '-' + uid().slice(-4);
  const ex = { id, name: name.trim(), group, type, custom: true };
  state.exercises.push(ex);
  save();
  return ex;
}
