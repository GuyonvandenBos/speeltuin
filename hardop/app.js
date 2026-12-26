"use strict";
/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (s, n) => { const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + n, 12)); };
const nice = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString(L("en-GB", "nl-NL"), { day: "numeric", month: "short" }); };
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const WORDS_NL = { day: ["dag", "dagen"], time: ["keer", "keer"], talk: ["praatje", "praatjes"], minute: ["minuut", "minuten"] };
const plural = (n, w) => L(`${n} ${w}${n === 1 ? "" : "s"}`, `${n} ${WORDS_NL[w][n === 1 ? 0 : 1]}`);
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ---------- saved data (stays in this browser) ---------- */
const KEY = "hardop-v1";
/* Turns anything (old save, imported file) into a valid state. */
function normalize(r) {
  r = r && typeof r === "object" ? r : {};
  const str = (v, n = 600) => typeof v === "string" ? v.slice(0, n) : "", num = (v, a, b, d) => typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d;
  const day = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : null, obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [];
  const tasks = new Set([...QUESTS, ...MISSIONS].map(q => q.id)), lessons = new Set(LESSONS.map(l => l.id)), chats = new Set(CHATS.map(c => c.id));
  const pick = (o, ok, f) => Object.fromEntries(Object.entries(obj(o)).filter(([k]) => ok(k)).map(([k, v]) => [k, f(v)]).filter(([, v]) => v !== null));
  const t = obj(r.today), ui = ["en", "nl"].includes(r.ui) ? r.ui : /^nl/i.test(navigator.language) ? "nl" : "en"; // ui = language of the app, lang = language someone speaks
  return {
    name: str(r.name, 30), ready: r.ready === true, dating: r.dating !== false, ui, lang: (r.ui || r.words) && ["en", "nl"].includes(r.lang) ? r.lang : ui, words: r.words === true, lvl: num(r.lvl, 1, 5, 1),
    xp: Object.fromEntries(Object.keys(SKILLS).map(k => [k, Math.round(num(obj(r.xp)[k], 0, 1e6, 0))])),
    today: day(t.d) && tasks.has(t.id) ? { d: t.d, id: t.id, done: t.done === true } : null,
    run: pick(r.run, k => tasks.has(k), v => ({ before: num(obj(v).before, 0, 10, 5), fear: str(obj(v).fear), when: str(obj(v).when, 200) })),
    log: arr(r.log).filter(l => day(l.d) && tasks.has(l.id)).map(l => ({ d: l.d, id: l.id, before: num(l.before, 0, 10, 5), after: num(l.after, 0, 10, 5), fear: str(l.fear), came: ["no", "part", "yes"].includes(l.came) ? l.came : "", note: str(l.note, 1000), done: l.done === true })),
    lessons: pick(r.lessons, k => lessons.has(k), day), know: pick(r.know, k => lessons.has(k), v => day(str(obj(v).d)) ? { b: Math.round(num(v.b, 0, 4, 0)), d: v.d } : null), chats: pick(r.chats, k => chats.has(k), v => num(v, 1, 9999, 1)),
    talks: arr(r.talks).filter(k => day(k.d)).map(k => ({ d: k.d, p: str(k.p, 200), secs: num(k.secs, 0, 600, 0) })),
    days: pick(r.days, day, v => num(v, 1, 999, 1)),
    /* the game. Saves from before the game start with notes for what was already done. */
    notes: Math.round(num(r.notes, 0, 1e6, Object.keys(SKILLS).reduce((a, k) => a + num(obj(r.xp)[k], 0, 1e6, 0), 0) / 2)),
    town: Array.isArray(r.town) ? [...new Set(r.town)].filter(id => TOWN.some(b => b.id === id)) : [],
    boss: day(obj(r.boss).w) ? { w: r.boss.w, dmg: num(r.boss.dmg, 0, BOSS_HP, 0) } : null,
    wins: Array.isArray(r.wins) ? [...new Set(r.wins.filter(w => typeof w === "string" && day(w)))] : [],
    acts: day(obj(r.acts).d) ? { d: r.acts.d, ...Object.fromEntries(["q", "l", "c", "t"].map(k => [k, num(r.acts[k], 0, 999, 0)])) } : null,
    chest: typeof r.chest === "string" && day(r.chest) || "", lock: r.lock === true, sound: r.sound === true,
  };
}
let S;
try { S = normalize(JSON.parse(localStorage.getItem(KEY))); } catch { S = normalize(); }
let saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!saveFailed) toast(L("This browser isn't letting me save. Make a backup under You.", "Deze browser laat me niets bewaren. Maak een back-up bij Jij.")); saveFailed = true; } }

/* Puts every text in one language. The texts themselves are in content.js and content.nl.js. */
function setLang(l) { LANG = l; document.documentElement.lang = l; for (const [o, en, nl] of TEXTS) Object.assign(o, l === "nl" ? nl : en); }

/* ---------- rules ---------- */
const byId = id => QUESTS.find(q => q.id === id) || MISSIONS.find(m => m.id === id);
const level = xp => { let n = 1, left = xp, need = 50; while (left >= need) { left -= need; n++; need = 50 + (n - 1) * 25; } return { n, left, need }; };
const totalXp = () => Object.values(S.xp).reduce((a, b) => a + b, 0);
const TIERS = [["Bronze", 0], ["Silver", 300], ["Gold", 900], ["Prism", 2000]];
["Brons", "Zilver", "Goud", "Prisma"].forEach((n, i) => tr(TIERS[i], { 0: n }));
const tier = () => TIERS.findLastIndex(t => totalXp() >= t[1]);
/* Streak: one missed day in every seven is a rest day and doesn't break it. Returns the length and the rest days used. */
function streak(days = S.days, today = ymd()) {
  let d = days[today] ? today : shift(today, -1), n = 0, since = 7; const rest = new Set();
  for (;;) {
    if (days[d]) { n++; since++; }
    else if (since >= 7 && days[shift(d, -1)]) { rest.add(d); since = 0; }
    else break;
    d = shift(d, -1);
  }
  return n ? { n, rest } : { n: 0, rest: new Set() };
}
const acts = () => { const d = ymd(); return S.acts && S.acts.d === d ? S.acts : (S.acts = { d, q: 0, l: 0, c: 0, t: 0 }); };
const boss = () => { const w = weekOf(ymd()); return S.boss && S.boss.w === w ? S.boss : (S.boss = { w, dmg: 0 }); };
const didToday = () => { const a = acts(); return a.q + a.l + a.c + a.t > 0; };
/* Hands out everything one exercise earns. kind: q quest, l lesson, c chat, t talk. */
function reward(k, xp, kind) {
  const a = level(S.xp[k]).n, t = tier(), d = ymd(), ready = goalsFor(d, acts()).every(g => g.done), m = boss(), i = bossOf(m.w);
  S.xp[k] += xp; S.notes += xp; S.days[d] = (S.days[d] || 0) + 1; acts()[kind]++;
  const hit = Math.min(xp, BOSS_HP - m.dmg); m.dmg += hit;
  const won = hit > 0 && m.dmg >= BOSS_HP; if (won) { S.notes += BOSS_PRIZE; S.wins.push(m.w); }
  save(); pushSync();
  const b = level(S.xp[k]).n, up = tier() > t ? L(`Your card is now ${TIERS[tier()][0]}!`, `Je kaart is nu ${TIERS[tier()][0]}!`) : b > a ? L(`${SKILLS[k].who} reached level ${b}!`, `${SKILLS[k].who} is nu niveau ${b}!`) : "";
  jingle(won || up);
  return `<div class="loot"><span class="k-${k}">+${xp} ${SKILLS[k].name}</span><span>${NOTE}+${xp}</span>${hit ? `<span>${esc(BOSSES[i][0])} −${hit}</span>` : ""}</div>${up ? `<p class="big mid">${esc(up)}</p>` : ""}
  ${won ? `<section class="panel won"><div>${monster(i, 1)}</div><div><h3>${esc(BOSSES[i][0])}${L(" is gone", " is weg")}</h3><p>${esc(BOSSES[i][2])} ${L(`You get ${BOSS_PRIZE} notes.`, `Je krijgt ${BOSS_PRIZE} noten.`)}</p></div></section>` : ""}
  ${!ready && S.chest !== d && goalsFor(d, acts()).every(g => g.done) ? `<p class="big mid">${L("All three goals done. Your chest is waiting under Today.", "Alle drie de doelen gehaald. Je kist staat klaar bij Vandaag.")}</p>` : ""}${S.lock ? unlockLink("alt") : ""}`;
}
/* Tells the iPhone shortcut that today is done. The date goes along, so yesterday's key doesn't work. */
const unlockLink = (cls = "") => `<a class="btn ${cls}" href="shortcuts://run-shortcut?name=Hardop%20done&input=text&text=${ymd()}">${L("Unlock my apps", "Ontgrendel mijn apps")}</a>`;
/* Two or five soft notes, only when sound is on. */
function jingle(big) {
  try { navigator.vibrate && navigator.vibrate(big ? [40, 60, 90] : 30); } catch {}
  if (!S.sound) return;
  try {
    const A = window.AudioContext || window.webkitAudioContext, x = new A(), notes = big ? [523, 659, 784, 1047, 1319] : [659, 988];
    notes.forEach((f, i) => { const o = x.createOscillator(), g = x.createGain(), t = x.currentTime + i * .11; o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .35); o.connect(g).connect(x.destination); o.start(t); o.stop(t + .4); });
    setTimeout(() => x.close(), 1500);
  } catch {}
}
const confetti = () => `<div class="confetti" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${["#2f5bff", "#ffd23f", "#ff4f8b", "#8a5cf6", "#fff"][i % 5]};animation-delay:${(i % 9) * .09}s;animation-duration:${1.6 + (i % 5) * .25}s"></i>`).join("")}</div>`;
function pickQuest(lvl = S.lvl, not = null) {
  const recent = new Set(S.log.slice(-20).map(l => l.id)), pool = QUESTS.filter(q => q.id !== not && (S.dating || q.k !== "s"));
  const want = Math.round(lvl), near = pool.filter(q => q.lvl === want), fresh = near.filter(q => !recent.has(q.id));
  return shuffle(fresh.length ? fresh : near)[0];
}
function todayQuest() {
  const d = ymd();
  if (!S.today || S.today.d !== d) {
    const keep = S.today && !S.today.done && S.run[S.today.id];
    S.today = { d, id: keep ? S.today.id : pickQuest().id, done: false }; save();
  }
  return byId(S.today.id);
}
const nextLesson = () => LESSONS.find(l => !S.lessons[l.id]);
const doneTask = id => S.log.some(l => l.id === id && l.done);
const BADGES = () => {
  const q = S.log.filter(l => l.done).length, l = Object.keys(S.lessons).length, t = S.talks.length, c = Object.keys(S.chats).length, w = S.log.filter(x => x.done && x.before > x.after).length;
  return [["c", 1, q, L("First quest", "Eerste quest")], ["c", 5, q, "5 quests"], ["c", 25, q, "25 quests"], ["c", 50, q, "50 quests"], ["p", 1, t, L("First talk", "Eerste praatje")], ["p", 10, t, L("10 talks", "10 praatjes")], ["w", 1, c, L("First chat", "Eerste gesprek")], ["w", 8, c, L("Every chat", "Elk gesprek")], ["s", 6, l, L("6 lessons", "6 lessen")], ["s", 24, l, L("Every lesson", "Elke les")], ["c", 5, w, L("5 times easier than feared", "5 keer makkelijker dan gevreesd")], ["p", 7, streak().n, L("7 days", "7 dagen")], ["p", 30, streak().n, L("30 days", "30 dagen")], ["s", 1, S.wins.length, L("First monster", "Eerste monster")], ["s", 8, S.wins.length, "8 monsters"], ["w", 6, S.town.length, L("6 places awake", "6 plekken wakker")], ["w", 12, S.town.length, L("Whole town awake", "Hele dorp wakker")]];
};

/* ---------- pieces ---------- */
const tag = k => `<span class="tag k-${k}"><i style="background:var(--k)"></i>${SKILLS[k].name}</span>`;
const btn = (label, a, v = "", cls = "") => `<button class="btn ${cls}" data-a="${a}" data-v="${esc(v)}">${label}</button>`;
const PLACE_FOR = { c: "street", w: "cafe", s: "park", p: "office" };
let toastTimer;
function toast(t) { const el = $("toast"); el.textContent = t; try { el.hidePopover(); el.showPopover(); } catch {} clearTimeout(toastTimer); toastTimer = setTimeout(() => { try { el.hidePopover(); } catch {} }, 3500); }

/* ---------- tabs ---------- */
let tab = "today", cat = "Everyday";
const TABS = { today: "Today", learn: "Learn", practice: "Practice", town: "Town", you: "You" };
tr(TABS, { today: "Vandaag", learn: "Leren", practice: "Oefenen", town: "Dorp", you: "Jij" });
const VIEW = {
  today() {
    const q = todayQuest(), r = S.run[q.id], done = S.today.done, st = streak(), now = ymd(), l = nextLesson(), who = SKILL_CAST[q.k];
    const monday = shift(now, -((new Date().getDay() + 6) % 7)), open = MISSIONS.filter(m => S.run[m.id]);
    const last = S.log[S.log.length - 1];
    return `<div class="top"><div class="logo">Hardop</div><button class="pill" data-a="calm">${L("I'm nervous", "Ik ben zenuwachtig")}</button></div>
    <section class="panel hero">${done ? scene(PLACE_FOR[q.k], [who, who === "bolt" ? "mello" : "bolt"], ["happy", "happy"]) : scene(PLACE_FOR[q.k], [who], [r ? "talk" : "happy"], r ? L("You can do this shaky.", "Bibberen mag gewoon.") : "")}<div>
      ${done ? `<h1>${L("That's today's quest", "Dat was je quest van vandaag")}</h1><p>${last && last.done ? (last.before > last.after ? L(`You expected a ${last.before}, it was a ${last.after}. Remember that next time.`, `Je verwachtte een ${last.before}, het was een ${last.after}. Onthoud dat voor de volgende keer.`) : last.after > last.before ? L("It was harder than you expected, and you still did it.", "Het was moeilijker dan je dacht, en je deed het toch.") : L("It went about as you expected, and you did it.", "Het ging ongeveer zoals je dacht, en je hebt het gedaan.")) : L("You tried, and that counts as practice.", "Je hebt het geprobeerd, en ook dat is oefenen.")}</p><button class="btn" data-a="more">${L("Give me another one", "Geef me er nog een")}</button>`
      : `${tag(q.k)}<h1 style="font-size:clamp(24px,6.4vw,34px)">${esc(q.title)}</h1><p>${esc(q.tip)}</p>
      ${r ? `${r.when ? `<p><b>${L("Your plan:", "Je plan:")}</b> ${esc(r.when)}</p>` : ""}<button class="btn" data-a="finish" data-v="${q.id}">${L("I'm back, let's compare", "Ik ben terug, even vergelijken")}</button><button class="link" data-a="unrun" data-v="${q.id}">${L("Cancel this attempt", "Toch niet doen")}</button>`
      : `<button class="btn" data-a="begin" data-v="${q.id}">${L("I'm going to do this", "Dit ga ik doen")}</button><div class="row three">${q.lvl > 1 ? btn(L("Smaller", "Kleiner"), "swap", -1, "alt") : ""}${btn(L("Different", "Anders"), "swap", 0, "alt")}${q.lvl < 5 ? btn(L("Bigger", "Groter"), "swap", 1, "alt") : ""}</div>`}`}
    </div></section>
    ${gameToday(now, st.n)}
    ${open.map(m => `<section class="panel"><span class="tag">${L("Mission in progress", "Missie bezig")}</span><h3>${esc(m.title)}</h3><p>${esc(m.tip)}</p><button class="btn" data-a="finish" data-v="${m.id}">${L("I'm back, let's compare", "Ik ben terug, even vergelijken")}</button></section>`).join("")}
    <section class="panel"><h2>${st.n ? `${plural(st.n, "day")}${L(" in a row", " op rij")}` : L("Your week", "Jouw week")}</h2><div class="week">${L("MTWTFSS", "MDWDVZZ").split("").map((n, i) => { const d = shift(monday, i); return `<div><div class="day ${S.days[d] ? "on" : st.rest.has(d) ? "rest" : ""} ${d === now ? "now" : ""} ${d > now ? "off" : ""}" role="img" aria-label="${nice(d)}${S.days[d] ? L(", practised", ", geoefend") : ""}">${S.days[d] ? icon("check") : n}</div></div>`; }).join("")}</div><p class="mute">${L("Anything you do here counts. You can miss one day a week without losing your streak.", "Alles wat je hier doet telt mee. Eén dag per week overslaan mag, dan houd je je reeks.")}</p></section>
    ${l ? `<button class="panel item" data-a="lesson" data-v="${l.id}" style="display:flex;padding:14px 20px"><span style="width:58px;flex:none">${avatar(SKILL_CAST[l.k])}</span><span>${esc(l.title)}<small>${L("Next lesson, about two minutes", "Volgende les, ongeveer twee minuten")}</small></span>${icon("next")}</button>` : ""}`;
  },
  learn() {
    const up = nextLesson(), due = dueLessons().length;
    return `<div class="top"><h1>${L("Learn", "Leren")}</h1></div>${due ? `<section class="panel"><h2>${L("Do you still know this?", "Weet je dit nog?")}</h2><p>${L(`Questions about ${due === 1 ? "one lesson" : `${due} lessons`} you did earlier. ${due === 1 ? "" : "The ones you found hard come first."}`, `Vragen over ${due === 1 ? "één les" : `${due} lessen`} van eerder. ${due === 1 ? "" : "Wat je lastig vond, komt eerst."}`)}</p>${btn(L("Quiz me", "Overhoor me"), "review")}</section>` : ""}${COURSES.map(c => {
      const all = c.chapters.flatMap(h => h.lessons), n = all.filter(l => S.lessons[l.id]).length;
      return `<section class="panel course k-${c.k}"><div class="chead"><div><h2>${esc(c.title)}</h2><div class="bar" role="img" aria-label="${L(`${n} of ${all.length} lessons done`, `${n} van ${all.length} lessen gedaan`)}"><i style="width:${n / all.length * 100}%"></i></div></div>${avatar(SKILL_CAST[c.k], n === all.length ? "happy" : "calm")}</div>
      ${c.chapters.map(h => `<div class="list"><div class="chap">${esc(h.title)}</div>${h.lessons.map((l, i) => `<button class="item ${l === up ? "upnext" : ""}" data-a="lesson" data-v="${l.id}"><span class="dot ${S.lessons[l.id] ? "done" : ""}">${S.lessons[l.id] ? icon("check") : i + 1}</span><span>${esc(l.title)}${l === up ? `<small>${L("Up next", "Nu aan de beurt")}</small>` : ""}</span></button>`).join("")}
      <button class="item" data-a="mission" data-v="${h.mission.id}"><span class="dot ${doneTask(h.mission.id) ? "done" : ""}">${icon(doneTask(h.mission.id) ? "check" : "today")}</span><span>${esc(h.mission.title)}<small>${S.run[h.mission.id] ? L("In progress", "Bezig") : L("Mission, out in the real world", "Missie, in het echte leven")}</small></span></button></div>`).join("")}</section>`; }).join("")}
    <section class="panel"><h2>${L("Where this comes from", "Waar dit vandaan komt")}</h2><p>${L("The lessons lean on published research and on how therapists treat social anxiety. The texts are written for this app.", "De lessen leunen op gepubliceerd onderzoek en op hoe therapeuten sociale angst behandelen. De teksten zijn voor deze app geschreven.")}</p><div class="list">${SOURCES.map(([a, b, u]) => `<a class="item" style="color:inherit;text-decoration:none" href="${u}" target="_blank" rel="noopener"><span></span><span>${a}<small>${b}</small></span>${icon("next")}</a>`).join("")}</div></section>`;
  },
  practice() {
    return `<div class="top"><h1>${L("Practice", "Oefenen")}</h1></div>
    <section class="panel"><h2>${L("Talk out loud", "Praat hardop")}</h2><p>${L("Pick a topic and talk for a minute. Listen back and get one thing to keep and one thing to try.", "Kies een soort onderwerp en praat een minuut. Luister terug en krijg één ding om te houden en één ding om te proberen.")}</p>
    <div class="chips" role="group" aria-label="${L("Topic group", "Soort onderwerp")}">${Object.keys(PROMPTS).filter(c => S.dating || c !== "Dating").map(c => `<button class="chip" data-a="cat" data-v="${c}" aria-pressed="${c === cat}">${CATS[c]}</button>`).join("")}</div>
    ${btn(L("Give me a topic", "Geef me een onderwerp"), "talk")}<p class="mute">${S.talks.length ? L(`${plural(S.talks.length, "talk")} so far, ${plural(Math.max(1, Math.round(S.talks.reduce((a, t) => a + t.secs, 0) / 60)), "minute")} of speaking.`, `Al ${plural(S.talks.length, "talk")}, samen ${plural(Math.max(1, Math.round(S.talks.reduce((a, t) => a + t.secs, 0) / 60)), "minute")} gepraat.`) : L("Your recording is never saved. It's gone when you close the screen.", "Je opname wordt nooit bewaard. Sluit je het scherm, dan is die weg.")}</p></section>
    <section class="panel"><h2>${L("Practice chats", "Oefengesprekken")}</h2><p>${L("Awkward moments with nothing at stake. Pick the wrong answers too, they're often the funniest.", "Ongemakkelijke momenten waarbij niks mis kan gaan. Kies ook eens de foute antwoorden, dat zijn vaak de leukste.")}</p><div class="list">${CHATS.filter(c => S.dating || c.k !== "s").map(c => `<button class="item k-${c.k}" data-a="chat" data-v="${c.id}"><span style="width:52px;flex:none">${avatar(SKILL_CAST[c.k], S.chats[c.id] ? "happy" : "calm")}</span><span>${esc(c.title)}<small>${esc(c.who)}</small></span>${S.chats[c.id] ? `<span class="dot done">${icon("check")}</span>` : icon("next")}</button>`).join("")}</div></section>`;
  },
  town() {
    const n = S.town.length, next = TOWN.filter(b => !S.town.includes(b.id)).sort((a, b) => a.price - b.price);
    return `<div class="top"><h1>${L("Town", "Dorp")}</h1><span class="pill" aria-label="${L(`${S.notes} notes`, `${S.notes} noten`)}">${NOTE}${S.notes}</span></div>
    <section class="panel hero">${townScene(S.town)}<div><h2>${n === 0 ? L("This town has gone silent", "Dit dorp is stilgevallen") : n === TOWN.length ? L("The whole town is awake", "Het hele dorp is wakker") : L(`${n} of ${TOWN.length} places awake`, `${n} van ${TOWN.length} plekken wakker`)}</h2><p>${n === 0 ? L("Nobody dares to say anything any more. Every time you practise you earn notes. Use them to bring the sound back, place by place.", "Niemand durft nog iets te zeggen. Elke keer dat je oefent verdien je muzieknoten. Daarmee breng je het geluid terug, plek voor plek.") : n === TOWN.length ? L("Listen to that. You did this, out loud. Notes keep coming in for the next thing we build.", "Hoor je dat? Dat heb jij gedaan, hardop. Je blijft noten verdienen voor wat er hierna komt.") : `${L("Last heard", "Laatst gehoord")}: ${esc(TOWN.find(b => b.id === S.town[S.town.length - 1]).sound.replace(/\.$/, ""))}.`}</p></div></section>
    ${next.length ? `<section class="panel"><h2>${L("Wake up the next place", "Maak de volgende plek wakker")}</h2><div class="list">${next.map(b => `<div class="item"><span class="thumb">${townIcon(b)}</span><span>${esc(b.name)}<small>${esc(b.sound)}</small></span><button class="buy" data-a="buy" data-v="${b.id}" ${S.notes < b.price ? "disabled" : ""} aria-label="${L(`Wake up ${esc(b.name)} for ${b.price} notes`, `Maak ${esc(b.name)} wakker voor ${b.price} noten`)}">${NOTE}${b.price}</button></div>`).join("")}</div></section>` : ""}
    ${S.wins.length ? `<section class="panel"><h2>${L("Monsters you beat", "Verslagen monsters")}</h2><div class="badges">${[...new Set(S.wins.map(bossOf))].map(i => { const c = S.wins.filter(w => bossOf(w) === i).length; return `<div class="badge"><span style="width:84px">${monster(i, 1)}</span>${esc(BOSSES[i][0])}${c > 1 ? `<small>${c} ${L("times", "keer")}</small>` : ""}</div>`; }).join("")}</div></section>` : ""}`;
  },
  you() {
    const t = tier(), total = totalXp(), nx = TIERS[t + 1], st = streak(), now = ymd(), best = Object.keys(SKILLS).reduce((a, b) => S.xp[b] > S.xp[a] ? b : a);
    const cmp = S.log.filter(l => l.done).slice(-8).reverse(), all = S.log.filter(l => l.done), easier = all.filter(l => l.before > l.after).length, feared = S.log.filter(l => l.fear && l.came), no = feared.filter(l => l.came === "no").length;
    const start = shift(now, -28 - ((new Date().getDay() + 6) % 7));
    const days = []; for (let d = start; d <= shift(now, 6 - ((new Date().getDay() + 6) % 7)); d = shift(d, 1)) days.push(d);
    return `<div class="top"><h1>${S.name ? esc(S.name) : L("You", "Jij")}</h1><button class="round" data-a="settings" aria-label="${L("Settings", "Instellingen")}">${icon("gear")}</button></div>
    <div class="card m${t}"><div>${scene("stage", [SKILL_CAST[best]], ["happy"])}<div class="in"><div class="hd"><h2>${TIERS[t][0]}</h2><b>${total} XP</b></div>
    ${Object.keys(SKILLS).map(k => { const l = level(S.xp[k]); return `<div class="stat k-${k}"><span>${SKILLS[k].name}</span><div class="bar"><i style="width:${l.left / l.need * 100}%"></i></div><span>${L("Level ", "Niveau ")}${l.n}</span></div>`; }).join("")}</div></div></div>
    <p style="text-align:center;font-weight:600">${nx ? L(`${nx[1] - total} XP to ${nx[0]}`, `Nog ${nx[1] - total} XP tot ${nx[0]}`) : L("The highest card there is", "De hoogste kaart die er is")}</p>
    <section class="panel"><h2>${L("Only you can see this", "Dit zie alleen jij")}</h2><p>${L("This profile lives on this device. Anyone else who opens the same link gets their own empty Hardop and can't see yours.", "Dit profiel staat op dit apparaat. Iemand anders die dezelfde link opent, krijgt een eigen lege Hardop en ziet niets van jou.")}</p><p class="mute">${L("New phone? Take your profile along with a backup, under Settings.", "Nieuwe telefoon? Neem je profiel mee met een back-up, bij Instellingen.")}</p></section>
    <section class="panel"><h2>${all.length ? L(`Easier than expected ${easier} out of ${plural(all.length, "time")}`, `${easier} van de ${plural(all.length, "time")} makkelijker dan verwacht`) : L("Fear against reality", "Angst tegen werkelijkheid")}</h2>
    ${cmp.length ? `<p class="tag" style="gap:16px"><span>${L("○ how hard you expected", "○ wat je verwachtte")}</span><span>${L("● how hard it was", "● hoe het was")}</span></p>${cmp.map(l => `<div class="gap"><small>${esc(byId(l.id).title)}</small><div class="t" role="img" aria-label="${L(`Expected ${l.before}, was ${l.after}`, `Verwacht ${l.before}, was ${l.after}`)}"><i style="left:${4 + Math.min(l.before, l.after) * 9.2}%;width:${Math.abs(l.before - l.after) * 9.2}%"></i><b style="left:${4 + l.before * 9.2}%"></b><b class="a" style="left:${4 + l.after * 9.2}%"></b></div></div>`).join("")}${feared.length ? `<p>${L(`You wrote down a fear ${plural(feared.length, "time")}.`, `Je schreef ${plural(feared.length, "time")} een angst op.`)} ${no === feared.length ? L("None of them came true.", "Daar kwam niks van uit.") : L(`${no} of them didn't come true.`, `${no} daarvan kwam niet uit.`)}</p>` : ""}` : `<p>${L("Before each quest you guess how hard it will be. Afterwards you fill in how it really was. Your first comparison shows up here.", "Voor elke quest gok je hoe moeilijk het wordt. Daarna vul je in hoe het echt was. Je eerste vergelijking zie je hier.")}</p>`}</section>
    <section class="panel"><h2>${st.n ? `${plural(st.n, "day")}${L(" in a row", " op rij")}` : L("The last weeks", "De afgelopen weken")}</h2><div class="week">${L("MTWTFSS", "MDWDVZZ").split("").map(x => `<span>${x}</span>`).join("")}${days.map(d => `<div class="day ${S.days[d] ? "on" : st.rest.has(d) ? "rest" : ""} ${d === now ? "now" : ""} ${d > now ? "off" : ""}" role="img" aria-label="${nice(d)}${S.days[d] ? L(", practised", ", geoefend") : ""}">${Number(d.slice(8))}</div>`).join("")}</div></section>
    <section class="panel"><h2>Badges</h2><div class="badges">${BADGES().map(([k, n, v, label]) => `<div class="badge k-${k} ${v >= n ? "" : "no"}"><b>${n}</b>${label}${v >= n ? "" : `<small>${L(`${v} of ${n}`, `${v} van ${n}`)}</small>`}</div>`).join("")}</div></section>
    ${S.log.length ? `<section class="panel"><h2>${L("Diary", "Dagboek")}</h2>${S.log.map((l, i) => [l, i]).slice(-15).reverse().map(([l, i]) => `<div class="log"><small>${nice(l.d)}${l.done ? "" : L(", tried", ", geprobeerd")}</small><h3>${esc(byId(l.id).title)}</h3>${l.fear ? `<p>${L("Feared:", "Bang voor:")} ${esc(l.fear)}</p>` : ""}${l.note ? `<p>${L("What happened:", "Wat er gebeurde:")} ${esc(l.note)}</p>` : ""}<button class="link" style="justify-self:start" data-a="del" data-v="${i}">${L("Delete", "Wissen")}</button></div>`).join("")}</section>` : ""}`;
  },
};
/* Goals, monster and app lock on the Today tab. */
function gameToday(now, days) {
  const g = goalsFor(now, acts()), all = g.every(x => x.done), got = S.chest === now, m = boss(), i = bossOf(m.w), B = BOSSES[i], left = BOSS_HP - m.dmg;
  return `<section class="panel"><h2>${got ? L("Chest opened", "Kist geopend") : all ? L("Your chest is ready", "Je kist is klaar") : L("Three goals, one chest", "Drie doelen, één kist")}</h2><div class="goals"><div class="list">${g.map(x => `<div class="goal"><span class="dot ${x.done ? "done k-c" : ""}">${x.done ? icon("check") : `${x.n}/${x.need}`}</span>${x.text}</div>`).join("")}</div><div class="chest ${all && !got ? "ready" : ""}">${chestArt(got)}</div></div>${got ? `<p class="mute">${L("Tomorrow there are three new goals and a new chest.", "Morgen zijn er drie nieuwe doelen en een nieuwe kist.")}</p>` : all ? btn(L("Open the chest", "Open de kist"), "chest") : ""}</section>
  <section class="panel"><div class="fight"><div>${monster(i, m.dmg / BOSS_HP)}</div><div><small>${L("This week's monster", "Monster van de week")}</small><h2>${esc(B[0])}</h2><p>${left ? `“${esc(B[1])}”` : esc(B[2])}</p></div></div>${left ? `<div class="hp"><div class="bar" role="img" aria-label="${L(`${left} of ${BOSS_HP} strength left`, `nog ${left} van ${BOSS_HP} kracht`)}"><i style="width:${left / BOSS_HP * 100}%"></i></div><b>${left}</b></div><p class="mute">${L(`Everything you practise makes it weaker. Beat it before Monday for ${BOSS_PRIZE} notes.`, `Alles wat je oefent maakt het zwakker. Versla het voor maandag en krijg ${BOSS_PRIZE} noten.`)}</p>` : `<p class="mute">${L("Beaten. A new one shows up on Monday.", "Verslagen. Maandag komt er een nieuwe.")}</p>`}</section>
  <section class="panel"><h2>${!S.lock ? L("Lock your apps until you've practised", "Zet je apps op slot tot je hebt geoefend") : didToday() ? L("You've earned your apps", "Je hebt je apps verdiend") : L("Your apps are waiting", "Je apps wachten op je")}</h2><p>${!S.lock ? L("Instagram stays closed until you've done one thing here. You set it up once on your iPhone.", "Instagram blijft dicht tot je hier één ding hebt gedaan. Je stelt het één keer in op je iPhone.") : didToday() ? L("Tap once and they work again until midnight.", "Tik één keer en ze werken weer tot middernacht.") : L("Do one thing in Hardop today. A lesson takes two minutes.", "Doe vandaag één ding in Hardop. Een les duurt twee minuten.")}</p>${!S.lock ? btn(L("Set up the lock", "Stel het slot in"), "lock", "", "alt") : `${didToday() ? unlockLink() : ""}<button class="link" data-a="lock">${L("Lock settings", "Slot instellen")}</button>`}</section>`;
}
function render(focus) {
  document.body.dataset.tab = tab;
  $("main").innerHTML = VIEW[tab]();
  $("nav").innerHTML = Object.entries(TABS).map(([k, n]) => `<a href="#${k}" ${k === tab ? 'aria-current="page"' : ""}>${icon(k)}${n}</a>`).join("");
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(document.body).backgroundColor;
  if (focus) { const m = $("main"); m.classList.add("enter"); clearTimeout(render.t); render.t = setTimeout(() => m.classList.remove("enter"), 1300); scrollTo(0, 0); $("main").focus({ preventScroll: true }); }
}
function goToday() { tab = "today"; history.replaceState(null, "", "#today"); closeAll(); scrollTo(0, 0); }
function route() { const h = location.hash.slice(1); tab = TABS[h] ? h : "today"; render(true); }

/* ---------- full-screen steps ---------- */
let F = null; // what is open now: { type, step, ... }
const dlg = $("dlg");
function show(html, { progress = null, start = false } = {}) {
  dlg.innerHTML = `<div class="dlg"><div class="dtop">${F.type === "intro" ? "" : `<button class="round" data-a="close" aria-label="${L(L("Close", "Sluiten"), "Sluiten")}">${icon("x")}</button>`}${progress === null ? "" : `<div class="bar" role="img" aria-label="${Math.round(progress * 100)}${L("% done", "% klaar")}"><i style="width:${progress * 100}%"></i></div>`}</div><div class="grow ${start ? "start" : ""}">${html[0]}</div>${html[1] || ""}</div>`;
  try { $("toast").hidePopover(); } catch {}
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  const h = dlg.querySelector("h1,h2,.big"); if (h) { h.tabIndex = -1; h.style.outline = "0"; h.focus({ preventScroll: true }); }
}
function closeAll() { stopMic(); if (F && F.url) URL.revokeObjectURL(F.url); F = null; if (dlg.open) dlg.close(); dlg.innerHTML = ""; render(); }
dlg.addEventListener("cancel", e => { e.preventDefault(); if (F && F.type === "intro") return; closeAll(); });
/* The happy end of every exercise. */
function finale(k, xp, kind, title, text) {
  const loot = reward(k, xp, kind);
  F = { type: "end" };
  show([`<div style="width:min(240px,60vw);margin:auto">${avatar(SKILL_CAST[k], "happy")}</div><h1 style="text-align:center">${esc(title)}</h1><p class="big" style="text-align:center">${esc(text)}</p>${loot}${confetti()}`, btn(L("Done", "Klaar"), "close")]);
}

/* First visit */
const FIRST = [["Looking at people and saying hi", 1], ["Asking a stranger something", 2], ["Starting a conversation", 3], ["Saying no, or walking up to a group", 4], ["Speaking in front of people", 5]];
["Mensen aankijken en hoi zeggen", "Een onbekende iets vragen", "Zelf een gesprek beginnen", "Nee zeggen, of op een groepje afstappen", "Praten voor een groep"].forEach((t, i) => tr(FIRST[i], { 0: t }));
function intro() {
  const s = F.step;
  if (s === 0) show([`<div class="chips lang" role="group" aria-label="Taal, language">${[["nl", "Nederlands"], ["en", "English"]].map(([v, t]) => `<button class="chip" lang="${v}" data-a="ui" data-v="${v}" aria-pressed="${S.ui === v}">${t}</button>`).join("")}</div><div class="pic">${scene("party", ["mello", "bolt", "flo"], ["happy", "talk", "happy"], L("Say it out loud.", "Zeg het hardop."))}</div><h1>${L("Get used to being heard", "Wen eraan dat je gehoord wordt")}</h1><p class="big">${L("One small real-life challenge a day, short lessons, and a safe place to practise talking.", "Elke dag één kleine uitdaging in het echte leven, korte lessen en een veilige plek om te oefenen met praten.")}</p><p>${L("Free, no account. Everything you write stays on this device, so nobody else with this link can see it.", "Gratis, zonder account. Alles wat je schrijft blijft op dit apparaat, dus niemand anders met deze link kan erbij.")}</p>`, btn(L("Let's start", "Beginnen"), "istep")]);
  if (s === 1) show([`<h2>${L("What should we call you?", "Hoe heet je?")}</h2><label class="field"><span class="mute on">${L("Your name, or leave it empty", "Je naam, of laat het leeg")}</span><input type="text" id="iname" maxlength="30" autocomplete="given-name" value="${esc(S.name)}" style="background:var(--panel)"></label><label class="tick"><input type="checkbox" id="idate" ${S.dating ? "checked" : ""}>${L("Include dating quests and chats", "Ook quests en gesprekken over daten")}</label>`, btn(L("Next", "Verder"), "istep")], { progress: .33 });
  if (s === 2) show([`<h2>${L("What feels a bit scary, but possible this week?", "Wat voelt een beetje eng, maar kan deze week wel?")}</h2>${FIRST.map(([t, n]) => `<button class="opt" data-a="ilvl" data-v="${n}">${t}</button>`).join("")}<p>${L("Your quests start here. They get bigger or smaller depending on how it goes.", "Hier beginnen je quests. Ze worden groter of kleiner, afhankelijk van hoe het gaat.")}</p>`], { progress: .66 });
  if (s === 3) show([`<h2>${L("This is practice, not therapy", "Dit is oefenen, geen therapie")}</h2><p class="big">${L("Being nervous around people is very normal, and practice helps many people.", "Zenuwachtig zijn bij mensen is heel normaal, en oefenen helpt veel mensen.")}</p><p>${L("Does fear keep you away from school, work or friends, or do you feel low most days? Then talk to your doctor as well. Social anxiety is very treatable.", "Houdt angst je weg van school, werk of vrienden, of voel je je de meeste dagen somber? Praat dan ook met je huisarts. Sociale angst is goed te behandelen.")}</p><p>${L("Thinking about suicide? In the Netherlands call 113 or 0800-0113 (free, day and night). Elsewhere, you can find help near you here:", "Denk je aan zelfmoord? Bel 113 of 0800-0113 (gratis, dag en nacht). In België bel je 1813. Hulp in andere landen vind je hier:")} <a href="https://findahelpline.com" target="_blank" rel="noopener" style="color:inherit">findahelpline.com</a></p>`, btn(L("Show me my first quest", "Laat mijn eerste quest zien"), "idone")], { progress: 1 });
}

/* Lesson */
function lesson() {
  const { l, step } = F, n = l.cards.length;
  if (step < l.cards.length) {
    const [text, moods, say] = l.cards[step];
    return show([`${step ? "" : `<h1 style="font-size:clamp(26px,7vw,36px)">${esc(l.title)}</h1>`}<div class="pic">${scene(l.bg, l.cast, moods, say)}</div><p class="big" aria-live="polite">${esc(text)}</p>`, `<div class="row">${step ? btn(L("Back", "Terug"), "lprev", "", "alt") : ""}${btn(L("Next", "Verder"), "lnext")}</div>`], { progress: step / n });
  }
  F.queue = [ask(l, "recall"), ask(l, "apply"), ...dueLessons(l.id).slice(0, 1).map(askOld)]; quizNext();
}
/* The quiz: after a lesson, or on its own to refresh older ones. Which question comes next is decided in quiz.js. */
function quizNext() {
  const it = F.it = F.queue.shift(); if (!it) return quizDone();
  F.type = "quiz"; F.w = question(it); F.answer = null; quiz();
}
function quiz() {
  const { it, w, answer: a } = F, right = a === 0; F.bar = Math.max(F.bar || 0, (F.asked || 0) / ((F.asked || 0) + F.queue.length + 1));
  const label = it.tries ? L("One more time", "Nog een keer") : it.old ? L(`From before: ${it.l.title}`, `Van eerder: ${it.l.title}`) : it.t === "true" ? L("True or not true?", "Waar of niet waar?") : it.t === "hard" ? L("A harder one", "Een lastigere") : L("What do you remember?", "Wat weet je nog?");
  show([`<span class="tag" style="justify-self:start">${esc(label)}</span><h2>${esc(w.q)}</h2>${w.order.filter(o => a === null || o === 0 || o === a).map(o => `<button class="opt ${a === null ? "" : o === 0 ? "yes" : "no"}" data-a="lans" data-v="${o}" ${a === null ? "" : "disabled"}>${esc(w.opts[o])}${a === null ? "" : o === 0 ? `<small>${L("Right answer", "Goede antwoord")}</small>` : o === a ? `<small>${L("Your answer", "Jouw antwoord")}</small>` : ""}</button>`).join("")}
  ${a === null ? "" : `<div class="panel" role="status"><h3>${right ? L("Exactly", "Precies") : L("Not quite", "Niet helemaal")}</h3><p>${w.read ? `<b>${L("From the lesson:", "Uit de les:")}</b> ` : ""}${esc(w.why)}</p>${right ? "" : `<p>${L("This question comes back in a moment.", "Deze vraag komt zo nog een keer terug.")}</p>`}</div>`}`, a === null ? "" : btn(L("Next", "Verder"), "qnext")], { progress: F.bar });
}
function quizAnswer(a) {
  const { it } = F; if (F.answer !== null) return; F.answer = a; const ok = a === 0; F.asked = (F.asked || 0) + 1;
  if (!it.tries && !it.easy) { F.first = (F.first || 0) + 1; if (ok) F.good = (F.good || 0) + 1; else if (!it.old) F.missed = true; }
  if (it.old && !it.tries) { learned(it.l, ok); save(); }
  F.queue = adapt(F.queue, it, ok); quiz();
}
function quizDone() {
  const { l, good = 0, first = 0 } = F, all = good === first, score = L(`${good} of ${first} right first time.`, `${good} van de ${first} in één keer goed.`), later = all ? L("Hardop will ask you again in a few days.", "Over een paar dagen vraagt Hardop het nog eens.") : L("What you missed comes back soon, so it sticks.", "Wat je miste komt snel terug, zo blijft het hangen.");
  const title = all ? L("Got it", "Gesnapt") : L("Now you've got it", "Nu heb je het");
  if (!l) return finale(F.k, 5, "l", title, `${score} ${later}`);
  const again = !!S.lessons[l.id]; learned(l, !F.missed); S.lessons[l.id] = ymd(); finale(l.k, again ? 2 : 10, "l", title, `${score} ${later}`);
}

/* Quest: guess first, do it, compare */
function begin() {
  const { q } = F;
  show([`<h2>${esc(q.title)}</h2>${q.mission ? `<p>${esc(q.tip)}</p>` : ""}<section class="panel"><label class="field" for="before">${L("How hard do you think this will be?", "Hoe moeilijk denk je dat dit wordt?")}</label><div class="row" style="align-items:center;flex-wrap:nowrap"><span class="num" id="bnum" style="width:62px">5</span><input type="range" id="before" min="0" max="10" value="5" data-num="bnum"></div><div class="scale"><span>${L("Easy", "Makkelijk")}</span><span>${L("Terrifying", "Doodeng")}</span></div>
  <label class="field">${L("What are you afraid will happen?", "Wat ben je bang dat er gebeurt?")}<textarea id="fear" maxlength="600" placeholder="${L("For example: they'll think I'm strange", "Bijvoorbeeld: ze vinden me vast raar")}"></textarea></label><label class="field">${L("When and where will you do it?", "Wanneer en waar ga je het doen?")}<input type="text" id="when" maxlength="200" placeholder="${L("After lunch, at the supermarket", "Na de lunch, in de supermarkt")}"></label></section><p>${L("You can leave the text empty. But a written guess is much harder for your memory to change later.", "Je mag de tekst leeg laten. Maar een gok die je opschrijft, kan je geheugen later veel moeilijker aanpassen.")}</p>`, btn(L("Off I go", "Daar ga ik"), "run", q.id)], { start: true });
}
function finish() {
  const { q } = F, r = S.run[q.id];
  if (F.step === 0) return show([`<h2>${esc(q.title)}</h2><p class="big">${L("How did it go?", "Hoe ging het?")}</p><button class="opt" data-a="did" data-v="1">${L("I did it", "Ik heb het gedaan")}</button><button class="opt" data-a="did" data-v="0">${L("I tried, but backed out", "Ik probeerde het, maar haakte af")}</button><button class="opt" data-a="close">${L("I haven't been yet", "Ik ben nog niet geweest")}</button>`]);
  show([`<h2>${F.did ? L("Now compare", "Nu vergelijken") : L("Backing out is information too", "Afhaken leert je ook iets")}</h2><section class="panel"><p>${L("Your guess was", "Je gok was")} <b>${L(`${r.before} out of 10`, `${r.before} van de 10`)}</b>.</p><label class="field" for="after">${L("How hard was it really?", "Hoe moeilijk was het echt?")}</label><div class="row" style="align-items:center;flex-wrap:nowrap"><span class="num" id="anum" style="width:62px">5</span><input type="range" id="after" min="0" max="10" value="5" data-num="anum"></div><div class="scale"><span>${L("Easy", "Makkelijk")}</span><span>${L("Terrifying", "Doodeng")}</span></div>
  ${r.fear ? `<p>${L("You were afraid of:", "Je was bang voor:")} <b>${esc(r.fear)}</b></p><div class="field" role="group" aria-label="${L("Did it happen?", "Gebeurde dat?")}">${L("Did that happen?", "Gebeurde dat?")}<div class="chips" style="margin:0;padding:4px 0">${[["no", L("No", "Nee")], ["part", L("A little", "Een beetje")], ["yes", L("Yes", "Ja")]].map(([v, t]) => `<button class="chip" data-a="came" data-v="${v}" aria-pressed="false">${t}</button>`).join("")}</div></div>` : ""}
  <label class="field">${F.did ? L("What actually happened?", "Wat gebeurde er echt?") : L("What stopped you?", "Wat hield je tegen?")}<textarea id="note" maxlength="1000" placeholder="${F.did ? L("One sentence is enough", "Eén zin is genoeg") : L("One sentence, no judgement", "Eén zin, zonder oordeel")}"></textarea></label></section>`, btn(L("Save", "Bewaar"), "fsave")], { start: true });
}
function saveQuest() {
  const { q, did, came = "" } = F, r = S.run[q.id], after = Number($("after").value), note = $("note").value.trim();
  S.log.push({ d: ymd(), id: q.id, before: r.before, after, fear: r.fear, came, note, done: did });
  delete S.run[q.id];
  if (!q.mission) S.lvl = clamp(S.lvl + (!did || after >= 8 ? -.5 : after <= 4 ? .5 : 0), 1, 5);
  if (S.today && S.today.id === q.id) S.today.done = true;
  finale(q.k, did ? (q.mission ? 30 : 15 + q.lvl * 5) : 5, "q", did ? L("You did that!", "Dat heb jij gedaan!") : L("You showed up", "Je was er"), !did ? L("Trying and backing out still teaches you where the edge is. The next quest will be a bit smaller.", "Ook van proberen en afhaken leer je waar je grens ligt. De volgende quest is iets kleiner.") : came === "no" ? L("And what you were afraid of didn't happen. Let that sink in for a second.", "En waar je bang voor was, gebeurde niet. Laat dat even binnenkomen.") : after < r.before ? L(`You expected a ${r.before} and it was a ${after}. Your fear was exaggerating.`, `Je verwachtte een ${r.before} en het was een ${after}. Je angst overdreef.`) : came === "yes" ? L("It happened, and you're still here. That's worth knowing too.", "Het gebeurde, en je bent er nog. Ook goed om te weten.") : L("It wasn't easy, and you did it anyway. That's what courage is.", "Het was niet makkelijk en je deed het toch. Dat is lef."));
}

/* Practice chat */
function chat() {
  const { c } = F, t = c.turns[F.step];
  if (F.step >= c.turns.length) {
    const max = c.turns.length * 2;
    return show([`<h2>${L("Now in your own words", "Nu in je eigen woorden")}</h2><p class="big">${esc(c.own)}</p><textarea id="own" aria-label="${L("Your sentence", "Jouw zin")}" maxlength="600" style="background:var(--panel)">${esc(F.own)}</textarea>${F.model ? `<section class="panel"><h3>${L("Check your own sentence", "Kijk je eigen zin na")}</h3>${c.checks.map((x, i) => `<label class="tick"><input type="checkbox" id="ck${i}">${esc(x)}</label>`).join("")}<p class="mute">${L("One way to say it:", "Zo kun je het zeggen:")} ${esc(c.model)}</p></section>` : ""}`,
      F.model ? btn(L("Finish", "Afronden"), "cdone") : `<div class="row">${btn(L("Skip", "Overslaan"), "cdone", "", "alt")}${btn(L("Check it", "Kijk het na"), "cmodel")}</div>`], { progress: .95, start: true });
  }
  const said = F.said;
  show([`${F.step || said !== null ? "" : `<div class="pic">${scene(c.bg, [SKILL_CAST[c.k]], ["talk"])}</div><h2>${esc(c.title)}</h2><p>${esc(c.goal)}</p>`}<div class="chat"><small class="mute on">${esc(c.who)}</small>${F.past.map(m => `<div class="msg ${m[0]}">${m[1]}</div>`).join("")}</div>`,
    said === null ? `<div class="list" style="gap:10px">${F.opts.map(o => `<button class="opt" data-a="csay" data-v="${o}">${esc(t[1][o][0])}</button>`).join("")}</div>` : btn(F.step + 1 < c.turns.length ? L("Go on", "Ga door") : L("Your turn", "Jouw beurt"), "cnext")], { progress: F.step / (c.turns.length + 1), start: true });
  if (F.step || said !== null) dlg.scrollTop = dlg.scrollHeight;
}
function chatTurn() { F.said = null; F.opts = shuffle([0, 1, 2]); const t = F.c.turns[F.step]; if (t) F.past.push(["", esc(t[0])]); chat(); }

/* Talking */
let mic = null;
const canHear = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
function newTopic() { const all = PROMPTS[cat].filter(p => p !== F.p); F.p = shuffle(all)[0]; }
function talkStart() {
  show([`<div class="mic">${avatar("tor", "calm")}</div><h1 style="text-align:center;font-size:clamp(26px,7vw,38px)">${esc(F.p)}</h1><button class="link" data-a="topic">${L("Another topic", "Ander onderwerp")}</button>
  <section class="panel"><label class="field">${L("How long?", "Hoelang?")}<select id="secs">${[30, 60, 120].map(n => `<option value="${n}" ${n === F.secs ? "selected" : ""}>${n < 60 ? n + L(" seconds", " seconden") : plural(n / 60, "minute")}</option>`).join("")}</select></label>
  ${canHear() ? `<label class="tick"><input type="checkbox" id="words" ${S.words ? "checked" : ""}>${L("Write down what I say and count filler words", "Schrijf op wat ik zeg en tel stopwoordjes")}</label><p class="mute">${L("Your browser does this. Some browsers send the sound to Google or Apple for it. Leave it off and everything stays on your device.", "Je browser doet dit. Sommige browsers sturen het geluid daarvoor naar Google of Apple. Laat het uit en alles blijft op je apparaat.")}</p><label class="field">${L("Language I speak", "Taal die ik spreek")}<select id="lang"><option value="en">${L("English", "Engels")}</option><option value="nl" ${S.lang === "nl" ? "selected" : ""}>${L("Dutch", "Nederlands")}</option></select></label>` : ""}</section>`, btn(L("Start talking", "Begin met praten"), "rec")], { start: true });
}
async function record() {
  const f = F, secs = F.secs = Number($("secs").value);
  if ($("words")) { S.words = $("words").checked; S.lang = $("lang").value; save(); }
  f.type = "rec";
  let stream = null, why = "";
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { why = e && e.name === "NotFoundError" ? L("No microphone found.", "Geen microfoon gevonden.") : L("The microphone isn't available here.", "De microfoon werkt hier niet."); }
  if (F !== f) { stream && stream.getTracks().forEach(t => t.stop()); return; } // closed while the browser was asking
  const m = mic = { stream, levels: [], chunks: [], text: "", t0: performance.now(), now: 0 };
  show([`<h1 style="text-align:center;font-size:clamp(24px,6.4vw,34px)">${esc(f.p)}</h1><div class="mic">${avatar("tor", "talk")}</div><p class="clock" id="clock">0:00</p>${stream ? "" : `<p style="text-align:center">${why} ${L("You can still practise with the timer.", "Je kunt wel oefenen met de klok.")}</p>`}`, btn(L("I'm done", "Ik ben klaar"), "stop")]);
  if (stream) {
    try {
      m.ctx = new (window.AudioContext || window.webkitAudioContext)(); m.ctx.resume();
      m.an = m.ctx.createAnalyser(); m.an.fftSize = 2048; m.ctx.createMediaStreamSource(stream).connect(m.an); m.buf = new Float32Array(2048);
    } catch { m.an = null; }
    try { m.rec = new MediaRecorder(stream); m.rec.ondataavailable = e => e.data.size && m.chunks.push(e.data); m.rec.start(); } catch { m.rec = null; }
    if (S.words && canHear()) try {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition, r = m.sr = new R();
      let base = "";
      r.lang = S.lang === "nl" ? "nl-NL" : "en-US"; r.continuous = true; r.interimResults = true;
      r.onresult = e => { let t = ""; for (const x of e.results) t += x[0].transcript + " "; m.text = (base + t).replace(/\s+/g, " ").trim(); };
      r.onerror = e => { if (/not-allowed|service|audio-capture|language/.test(e.error)) m.sr = null; };
      r.onend = () => { if (mic === m && m.sr && !m.stopping) { base = m.text ? m.text + " " : ""; try { r.start(); } catch {} } };
      r.start();
    } catch { m.sr = null; }
  }
  const pic = dlg.querySelector(".mic svg"), cl = $("clock");
  m.timer = setInterval(() => {
    m.now = (performance.now() - m.t0) / 1000;
    if (m.an) { m.an.getFloatTimeDomainData(m.buf); let s = 0; for (const v of m.buf) s += v * v; const l = Math.sqrt(s / m.buf.length); m.levels.push([m.now, l]); pic.style.transform = `scale(${1 + Math.min(.22, l * 1.8)})`; }
    cl.textContent = `${clock(Math.min(m.now, secs))} / ${clock(secs)}`;
    if (m.now >= secs) talkStop();
  }, 50);
}
/* Lets go of the microphone, whatever state it is in. */
function stopMic() {
  const m = mic; if (!m) return; mic = null; clearInterval(m.timer);
  if (m.sr) { m.sr.onend = null; try { m.sr.abort(); } catch {} }
  if (m.rec && m.rec.state !== "inactive") { m.rec.onstop = null; try { m.rec.stop(); } catch {} }
  if (m.stream) m.stream.getTracks().forEach(t => t.stop());
  if (m.ctx) m.ctx.close().catch(() => {});
}
async function talkStop() {
  const m = mic, f = F; if (!m || m.stopping) return; m.stopping = true; clearInterval(m.timer);
  if (m.now < 5) { stopMic(); f.type = "talk"; talkStart(); return toast(L("That was very short. Give yourself at least five seconds.", "Dat was wel heel kort. Gun jezelf minstens vijf seconden.")); }
  const wait = (go, ms) => new Promise(ok => { go(ok); setTimeout(ok, ms); });
  await Promise.all([
    m.rec && m.rec.state !== "inactive" && wait(ok => { m.rec.onstop = ok; m.rec.stop(); }, 1500),
    m.sr && wait(ok => { m.sr.onend = ok; try { m.sr.stop(); } catch { ok(); } }, 1500),
  ]);
  if (F !== f) return stopMic();
  const wanted = S.words && canHear() && m.stream, secs = Math.min(m.now, f.secs), text = m.text;
  if (m.chunks.length) f.url = URL.createObjectURL(new Blob(m.chunks, { type: m.rec.mimeType || m.chunks[0].type }));
  const sound = m.an ? measureSound(m.levels) : null; stopMic();
  if (m.an && !sound) { // microphone on, but silence: don't pretend there was a talk
    f.type = "talk"; if (f.url) { URL.revokeObjectURL(f.url); f.url = null; } talkStart(); return toast(L("I couldn't hear anything. Is your microphone muted?", "Ik hoorde niks. Staat je microfoon uit?"));
  }
  const r = feedback({ secs, sound, text, lang: S.lang });
  S.talks.push({ d: ymd(), p: f.p, secs: Math.round(secs) });
  const loot = reward("p", secs < 20 ? 5 : 15, "t");
  let shown = "", at = 0; for (const h of r.hits) { if (h.i < at) continue; shown += esc(text.slice(at, h.i)) + `<mark>${esc(text.slice(h.i, h.i + h.n))}</mark>`; at = h.i + h.n; } shown += esc(text.slice(at));
  const facts = [[clock(secs), L("talked", "gepraat")]];
  if (sound) facts.push([sound.pauses, L("pauses of a second or more", "pauzes van een seconde of langer")], [`${sound.long.toFixed(1).replace(".", L(".", ","))} s`, L("longest silence", "langste stilte")]);
  if (r.wpm) facts.push([r.wpm, L("words a minute. Relaxed talking is about 110 to 160", "woorden per minuut. Rustig praten is ongeveer 110 tot 160")]);
  if (r.words) facts.push([r.fill, L("filler words", "stopwoordjes")], [r.soft, L("softeners, like sorry or maybe", "afzwakkers, zoals sorry of misschien")]);
  f.type = "talked";
  show([`<h1 style="font-size:clamp(26px,7vw,36px)">${esc(f.p)}</h1>${f.url ? `<audio controls src="${f.url}"></audio>` : ""}<section class="panel"><h3>${L("Keep doing", "Blijf dit doen")}</h3><p>${esc(r.good)}</p><h3>${L("Try next time", "Probeer de volgende keer")}</h3><p>${esc(r.next)}</p></section><section class="panel"><div class="facts">${facts.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("")}</div>${sound ? "" : `<p class="mute">${L("Without a microphone I can only time you.", "Zonder microfoon kan ik alleen de tijd meten.")}</p>`}${r.words ? `<p>${shown}</p><p class="mute">${L(`The transcript can contain mistakes, and browsers often leave out "um" and "uh" by themselves.`, `De tekst kan fouten bevatten, en browsers laten "eh" en "uhm" vaak zelf weg.`)}</p>` : wanted ? `<p class="mute">${L("No transcript this time. Some phones can't record and write along at once.", "Deze keer geen tekst. Sommige telefoons kunnen niet tegelijk opnemen en meeschrijven.")}</p>` : ""}</section>${loot}`, `<div class="row">${btn(L("Same topic again", "Nog eens dit onderwerp"), "again", "", "alt")}${btn(L("Done", "Klaar"), "close")}</div>`], { start: true });
}

/* Settings, calm, data */
function settings() {
  show([`<h2>${L("Settings", "Instellingen")}</h2><section class="panel"><label class="field">${L("Language", "Taal")}<select id="sui"><option value="nl">Nederlands</option><option value="en" ${S.ui === "en" ? "selected" : ""}>English</option></select></label><label class="field">${L("Your name", "Je naam")}<input type="text" id="sname" maxlength="30" value="${esc(S.name)}"></label><label class="field">${L("Quest size", "Grootte van je quests")}<select id="slvl">${L(["Tiny", "Small", "Medium", "Big", "Huge"], ["Piepklein", "Klein", "Gemiddeld", "Groot", "Enorm"]).map((t, i) => `<option value="${i + 1}" ${Math.round(S.lvl) === i + 1 ? "selected" : ""}>${t}</option>`).join("")}</select></label><label class="tick"><input type="checkbox" id="sdate" ${S.dating ? "checked" : ""}>${L("Include dating quests and chats", "Ook quests en gesprekken over daten")}</label><label class="tick"><input type="checkbox" id="ssound" ${S.sound ? "checked" : ""}>${L("Play a sound when I finish something", "Speel een geluidje als ik iets afmaak")}</label>${btn(L("Save", "Bewaar"), "ssave")}</section>
  <section class="panel" id="pushbox">${pushBox()}</section>
  <section class="panel"><h3>${L("Daily reminder", "Dagelijkse herinnering")}</h3><p>${L("This makes a repeating event for your own calendar app, which will give you the nudge.", "Dit maakt een terugkerende afspraak voor je eigen agenda-app, en die geeft je dan een seintje.")}</p><label class="field">${L("Time", "Tijd")}<input type="time" id="rtime" value="17:00"></label>${btn(L("Add to calendar", "Zet in agenda"), "ics", "", "alt")}</section>
  <section class="panel"><h3>${L("Your data", "Je gegevens")}</h3><p>${L("Everything is stored only in this browser, so nobody else with this link can get to it. Clear your browser data and it's gone, so make a backup now and then, and don't share it.", "Alles staat alleen in deze browser, dus niemand anders met deze link kan erbij. Wis je je browsergegevens, dan is het weg. Maak dus af en toe een back-up en deel die met niemand.")}</p><div class="row">${btn(L("Save backup", "Bewaar back-up"), "backup", "", "alt")}${btn(L("Copy backup", "Kopieer back-up"), "copy", "", "alt")}</div><label class="field">${L("Put a backup back", "Zet een back-up terug")}<input type="file" id="restore" accept="application/json,.json"></label>${btn(L("Erase everything", "Wis alles"), "wipe", "", "alt")}</section>
  <section class="panel"><h3>${L("Need more than practice?", "Heb je meer nodig dan oefenen?")}</h3><p>${L("If fear keeps you from things that matter, talk to your doctor. In the Netherlands you can call 113 or 0800-0113, day and night, if you're thinking about suicide. Elsewhere:", "Houdt angst je weg van dingen die belangrijk voor je zijn? Praat met je huisarts. Denk je aan zelfmoord, bel dan 113 of 0800-0113, dag en nacht. In België bel je 1813. Andere landen:")} <a href="https://findahelpline.com" target="_blank" rel="noopener" style="color:inherit">findahelpline.com</a>.</p></section>`], { start: true });
}
function lockSetup() {
  const steps = (...a) => `<ol>${a.map(x => `<li>${x}</li>`).join("")}</ol>`;
  show([`<h2>${L("Lock your apps", "Zet je apps op slot")}</h2><p class="big">${L("Open Instagram before you've practised, and your iPhone sends you back to your home screen.", "Open je Instagram voordat je hebt geoefend, dan stuurt je iPhone je terug naar je beginscherm.")}</p><p>${L("A website isn't allowed to block apps. Your iPhone's own Shortcuts app can, and you set it up once.", "Een website mag geen apps blokkeren. De app Opdrachten op je iPhone kan dit wel, en je stelt het één keer in.")}</p>
  <section class="panel"><h3>${L("1. Make the key", "1. Maak de sleutel")}</h3>${steps(L("Open <b>Shortcuts</b>, tap <b>+</b> and name the shortcut exactly <b>Hardop done</b>.", "Open <b>Opdrachten</b>, tik op <b>+</b> en noem de opdracht precies <b>Hardop done</b> (ook in het Nederlands, anders werkt de knop niet)."), L("Add the action <b>Text</b>. Put the variable <b>Shortcut Input</b> in it.", "Voeg de taak <b>Tekst</b> toe. Zet daar de variabele <b>Opdrachtinvoer</b> in (Shortcut Input)."), L("Add <b>Save File</b>. Turn off <b>Ask Where to Save</b>, choose the <b>Shortcuts</b> folder, use the file name <b>hardop.txt</b> and turn on <b>Overwrite If File Exists</b>.", "Voeg <b>Bewaar bestand</b> toe. Zet de vraag waar het bestand moet komen uit, kies de map <b>Shortcuts</b> of <b>Opdrachten</b>, gebruik de naam <b>hardop.txt</b> en zet overschrijven aan."))}</section>
  <section class="panel"><h3>${L("2. Make the lock", "2. Maak het slot")}</h3>${steps(L("In Shortcuts, open <b>Automation</b>, tap <b>+</b> and choose <b>App</b>.", "Open in Opdrachten <b>Automatisering</b>, tik op <b>+</b> en kies <b>App</b>."), L("Choose the apps that distract you, then <b>Is Opened</b> and <b>Run Immediately</b>. Leave out apps you may need in a hurry, like phone, messages, maps and your bank.", "Kies de apps die je afleiden, en daarna <b>Wordt geopend</b> en <b>Voer onmiddellijk uit</b>. Sla apps over die je snel nodig kunt hebben, zoals telefoon, berichten, kaarten en je bank."), L("Make a new blank automation. Add <b>Get File from Folder</b>: the Shortcuts folder, path <b>hardop.txt</b>, with <b>Error If Not Found</b> off.", "Maak een nieuwe lege automatisering. Voeg <b>Haal bestand op uit map</b> toe (Get File from Folder): dezelfde map, pad <b>hardop.txt</b>, en zet de foutmelding als het bestand er niet is uit."), L("Add <b>Get Text from Input</b>.", "Voeg <b>Haal tekst op uit invoer</b> toe (Get Text from Input)."), L("Add <b>Format Date</b> for the current date, with the custom format <b>yyyy-MM-dd</b>.", "Voeg <b>Formatteer datum</b> toe voor de huidige datum. Kies bij Datumnotatie <b>Aangepast</b> en vul <b>yyyy-MM-dd</b> in."), L("Add <b>If</b>: the <b>Text</b> from the file <b>contains</b> the <b>Formatted Date</b>. Leave that part empty.", "Voeg <b>Als</b> toe: de <b>tekst</b> uit het bestand <b>bevat</b> de <b>geformatteerde datum</b>. Laat dat deel leeg."), L("Under <b>Otherwise</b>, add <b>Show Notification</b> with “First Hardop”, and then <b>Go to Home Screen</b>.", "Zet onder <b>Anders</b> eerst <b>Toon melding</b> met “Eerst Hardop”, en daarna <b>Ga naar beginscherm</b> (Go to Home Screen)."))}</section>
  <section class="panel"><h3>${L("3. Try it", "3. Probeer het")}</h3><p>${L("Open a locked app: you should land on your home screen. Do one exercise here, tap <b>Unlock my apps</b>, and open it again. The names of the steps can differ a little between iOS versions.", "Open een app die op slot zit: je hoort op je beginscherm uit te komen. Doe hier één oefening, tik op <b>Ontgrendel mijn apps</b> en open de app opnieuw. De namen van de stappen kunnen op jouw iPhone iets anders zijn.")}</p><p>${L("You stay in charge. To stop, turn the automation off in Shortcuts.", "Jij blijft de baas. Wil je stoppen? Zet de automatisering uit in Opdrachten.")}</p></section>
  <section class="panel"><h3>Android?</h3><p>${L("Android has no built-in version of this. Your goals, chest and monster work the same.", "Android heeft dit niet ingebouwd. Je doelen, kist en monster werken wel gewoon.")}</p></section>`, S.lock ? btn(L("Hide the unlock button", "Verberg de knop"), "lockoff", "", "alt") : btn(L("It's set up", "Het is ingesteld"), "lockon")], { start: true });
}
function calm() {
  show([`<h2>${L("Shaky is fine. You can go anyway.", "Bibberen mag. Je kunt toch gaan.")}</h2><p>${L("In through your nose while the circle grows, about four seconds. Out slowly while it shrinks, about six.", "Adem in door je neus terwijl de cirkel groeit, ongeveer vier seconden. Adem langzaam uit terwijl hij krimpt, ongeveer zes.")}</p><div class="breath" aria-hidden="true">${L("Breathe", "Adem")}</div><section class="panel"><h3>${L("Then look outward", "Kijk dan naar buiten")}</h3><p>${L("Name three things you see and two sounds you hear. After that, pick one thing about the other person you'd like to know.", "Noem drie dingen die je ziet en twee geluiden die je hoort. Bedenk daarna één ding dat je over de ander wilt weten.")}</p><h3>${L("And your first sentence?", "En je eerste zin?")}</h3><p>${L("You only need that one. The rest comes when they answer.", "Meer heb je niet nodig. De rest komt als de ander antwoord geeft.")}</p></section>`, btn(L("I'm ready", "Ik ben er klaar voor"), "close")], { start: true });
}
function download(name, type, text) {
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}
function calendar(time) {
  const now = new Date(), d = ymd(now).replace(/-/g, ""), t = time.replace(":", "") + "00", stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hardop//EN", "BEGIN:VEVENT", `UID:hardop-${now.getTime()}@hardop`, `DTSTAMP:${stamp}`, `DTSTART:${d}T${t}`, "DURATION:PT5M", "RRULE:FREQ=DAILY", L("SUMMARY:Hardop: today's quest", "SUMMARY:Hardop: je quest van vandaag"), "BEGIN:VALARM", "ACTION:DISPLAY", L("DESCRIPTION:Hardop: today's quest", "DESCRIPTION:Hardop: je quest van vandaag"), "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

/* ---------- actions ---------- */
let sure = null;
/* First tap asks, second tap does it. */
function confirmTap(el, key) { if (sure === key) { sure = null; return true; } sure = key; el.textContent = L("Tap again to delete", "Tik nog eens om te wissen"); setTimeout(() => { if (sure === key) sure = null; }, 4000); return false; }
const DO = {
  close: closeAll,
  istep() { if (F.step === 1) { S.name = $("iname").value.trim(); S.dating = $("idate").checked; save(); } F.step++; intro(); },
  ui(v) { S.ui = S.lang = v; save(); setLang(v); render(); intro(); },
  ilvl(v) { S.lvl = Number(v); F.step = 3; intro(); },
  idone() { S.ready = true; S.today = null; save(); goToday(); },
  calm() { F = { type: "calm" }; calm(); },
  swap(v) { const q = byId(S.today.id), n = pickQuest(q.lvl + Number(v), q.id); if (Number(v)) S.lvl = n.lvl; S.today = { d: ymd(), id: n.id, done: false }; save(); render(); },
  more() { S.today = { d: ymd(), id: pickQuest(S.lvl, S.today.id).id, done: false }; save(); render(true); },
  chest() { const d = ymd(); if (S.chest === d || !goalsFor(d, acts()).every(g => g.done)) return render(); const n = chestSize(d, streak().n); S.chest = d; S.notes += n; save(); jingle(true); F = { type: "end" };
    show([`<div style="width:min(240px,60vw);margin:auto">${chestArt(true)}</div><h1 class="mid">${L(`${n} notes`, `${n} noten`)}</h1><p class="big mid">${streak().n > 1 ? L(`That includes a bonus for ${streak().n} days in a row.`, `Daar zit een bonus in voor ${streak().n} dagen op rij.`) : L("Come back tomorrow and the next chest has a streak bonus.", "Kom morgen terug, dan zit er een reeksbonus in de kist.")}</p>${confetti()}`, `<div class="row">${btn(L("Close", "Sluiten"), "close", "", "alt")}${btn(L("To my town", "Naar mijn dorp"), "totown")}</div>`]); },
  totown() { closeAll(); location.hash = "town"; },
  buy(id) { const b = TOWN.find(x => x.id === id); if (!b || S.town.includes(id) || S.notes < b.price) return; S.notes -= b.price; S.town.push(id); save(); jingle(true); F = { type: "end" };
    const p = PEOPLE.find(x => x[3] === S.town.length), who = p && Object.values(SKILLS).find(k => k.who.toLowerCase() === p[0]).who;
    show([`<div style="width:min(230px,56vw);margin:auto">${townIcon(b)}</div><h1 class="mid">${L(`${esc(b.name)} is awake`, `${esc(b.name)}: wakker!`)}</h1><p class="big mid">${L("You hear:", "Je hoort:")} ${esc(b.sound)}</p>${who ? `<p class="mid"><b>${L(`${who} moved into your town.`, `${who} is in je dorp komen wonen.`)}</b></p>` : ""}${confetti()}`, btn(L("Look at my town", "Bekijk mijn dorp"), "close")]); },
  lock() { F = { type: "lock" }; lockSetup(); },
  lockon() { S.lock = true; save(); closeAll(); toast(L("The unlock button appears after your first exercise each day.", "De knop verschijnt elke dag na je eerste oefening.")); },
  lockoff() { S.lock = false; save(); closeAll(); toast(L("Button hidden. Turn off the automation in Shortcuts too.", "Knop verborgen. Zet ook de automatisering in Opdrachten uit.")); },
  begin(id) { F = { type: "begin", q: byId(id) }; begin(); },
  mission(id) { S.run[id] ? DO.finish(id) : DO.begin(id); },
  run(id) { const q = byId(id); S.run[id] = { before: Number($("before").value), fear: $("fear").value.trim(), when: $("when").value.trim() }; if (!q.mission) S.today = { d: ymd(), id, done: false }; save(); goToday(); toast(L("Good luck. Come back when you've done it.", "Succes! Kom terug als je het hebt gedaan.")); },
  unrun(id) { delete S.run[id]; save(); render(); },
  finish(id) { F = { type: "finish", q: byId(id), step: 0 }; finish(); },
  did(v) { F.did = v === "1"; F.step = 1; finish(); },
  came(v, el) { F.came = v; for (const b of el.parentNode.children) b.setAttribute("aria-pressed", b === el); },
  fsave: saveQuest,
  lesson(id) { F = { type: "lesson", l: LESSONS.find(l => l.id === id), step: 0 }; lesson(); },
  review() { const d = dueLessons().slice(0, 5); if (!d.length) return; F = { type: "quiz", k: d[0].k, queue: d.map(askOld) }; quizNext(); },
  lnext() { F.step++; lesson(); }, lprev() { F.step--; lesson(); },
  lans(v) { quizAnswer(Number(v)); }, qnext() { quizNext(); },
  cat(v) { cat = v; render(); },
  talk() { F = { type: "talk", secs: 60 }; newTopic(); talkStart(); },
  topic() { F.secs = Number($("secs").value); if ($("words")) { S.words = $("words").checked; S.lang = $("lang").value; } newTopic(); talkStart(); },
  rec: record, stop: talkStop,
  again() { if (F.url) URL.revokeObjectURL(F.url); F = { type: "talk", secs: F.secs, p: F.p }; talkStart(); },
  chat(id) { F = { type: "chat", c: CHATS.find(c => c.id === id), step: 0, past: [], pts: 0, own: "", model: false }; chatTurn(); },
  csay(v) { const o = F.c.turns[F.step][1][v]; F.said = Number(v); F.pts += o[1]; F.past.push(["me", esc(o[0])], ["", esc(o[2])], ["fb", `<b>${[L("Hmm, look what happens", "Hmm, kijk wat er gebeurt"), L("Could be stronger", "Kan sterker"), L("Strong", "Sterk")][o[1]]}</b>${esc(o[3])}`]); chat(); },
  cnext() { F.step++; if (F.step < F.c.turns.length) chatTurn(); else chat(); },
  cmodel() { F.own = $("own").value; if (!F.own.trim()) { toast(L("Write something first, however messy.", "Schrijf eerst iets, hoe rommelig ook.")); $("own").focus(); return; } F.model = true; chat(); },
  cdone() { const { c, pts } = F, again = !!S.chats[c.id]; S.chats[c.id] = (S.chats[c.id] || 0) + 1; finale(c.k, again ? 5 : 10, "c", L("Chat finished", "Gesprek klaar"), pts >= c.turns.length * 2 - 1 ? L("Clear and kind the whole way through. Now with a real person.", "Van begin tot eind duidelijk en vriendelijk. Nu met een echt mens.") : L("Making mistakes here is free. Play it again and see what changes.", "Fouten maken is hier gratis. Speel het nog eens en kijk wat er verandert.")); },
  settings() { F = { type: "settings" }; settings(); },
  ssave() { const ui = $("sui").value; if (ui !== S.ui) { S.ui = S.lang = ui; setLang(ui); pushSync(); } S.name = $("sname").value.trim(); const n = Number($("slvl").value), dating = $("sdate").checked, changed = n !== Math.round(S.lvl) || dating !== S.dating; if (n !== Math.round(S.lvl)) S.lvl = n; S.dating = dating; S.sound = $("ssound").checked; if (!dating && cat === "Dating") cat = "Everyday"; if (changed && S.today && !S.today.done && !S.run[S.today.id]) S.today = null; save(); closeAll(); toast(L("Saved", "Bewaard")); },
  pushon(v, el) { return pushOn(el); },
  async pushoff(v, el) { el.disabled = true; await pushOff().catch(() => {}); pushDraw(); toast(L("Messages are off", "Berichten staan uit")); },
  ics() { const t = $("rtime").value; if (!/^\d\d:\d\d$/.test(t)) return toast(L("Pick a time first.", "Kies eerst een tijd.")); download("hardop-reminder.ics", "text/calendar", calendar(t)); toast(L("Open the file to add it to your calendar.", "Open het bestand om het in je agenda te zetten.")); },
  backup() { download(`hardop-backup-${ymd()}.json`, "application/json", JSON.stringify(S)); },
  copy() { const no = () => toast(L("Copying isn't allowed here.", "Kopiëren mag hier niet.")); try { navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast(L("Backup copied", "Back-up gekopieerd")), no); } catch { no(); } },
  wipe(v, el) { if (!confirmTap(el, "wipe")) return; S = normalize({ ui: S.ui }); save(); pushOff().catch(() => {}); F = { type: "intro", step: 0 }; intro(); },
  del(v, el) { if (!confirmTap(el, "del" + v)) return; S.log.splice(Number(v), 1); save(); render(); },
};
document.addEventListener("click", e => { const el = e.target.closest("[data-a]"); if (el && !el.disabled) return DO[el.dataset.a](el.dataset.v, el);
  /* Tap a character or the monster and it jumps. */
  const c = e.target.closest(".chr,.fight svg"), body = c && c.querySelector(".bob,.ooze");
  if (body && body.animate && !matchMedia("(prefers-reduced-motion:reduce)").matches) body.animate([{ transform: "none" }, { transform: "scale(1.14,.8)", offset: .18 }, { transform: "translateY(-34px) scale(.92,1.1) rotate(5deg)", offset: .5 }, { transform: "scale(1.1,.86)", offset: .82 }, { transform: "none" }], { duration: 620, easing: "ease-out" });
});
document.addEventListener("input", e => { if (e.target.dataset.num) $(e.target.dataset.num).textContent = e.target.value; if (e.target.id === "own") F.own = e.target.value; });
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "iname") { e.preventDefault(); DO.istep(); } });
document.addEventListener("change", async e => {
  if (e.target.id !== "restore" || !e.target.files[0]) return;
  try { const raw = JSON.parse(await e.target.files[0].text()); if (!raw || typeof raw !== "object" || !raw.xp || !Array.isArray(raw.log)) throw 0; S = normalize(raw); save(); setLang(S.ui); closeAll(); toast(L("Your backup is back", "Je back-up staat er weer in")); }
  catch { toast(L("That isn't a Hardop backup.", "Dat is geen back-up van Hardop.")); e.target.value = ""; }
});
let shownDay = ymd();
document.addEventListener("visibilitychange", () => { if (!document.hidden && !dlg.open && ymd() !== shownDay) { shownDay = ymd(); render(); } });
addEventListener("hashchange", () => { if (dlg.open && F && F.type !== "intro") closeAll(); route(); });
addEventListener("pagehide", stopMic);
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => render());
setLang(S.ui);
route();
if (!S.ready) { F = { type: "intro", step: 0 }; intro(); }
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").then(pushSync).catch(() => {});
