"use strict";
/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (s, n) => { const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + n, 12)); };
const nice = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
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
  const t = obj(r.today);
  return {
    name: str(r.name, 30), ready: r.ready === true, dating: r.dating !== false, lang: r.lang === "nl" ? "nl" : "en", words: r.words === true, lvl: num(r.lvl, 1, 5, 1),
    xp: Object.fromEntries(Object.keys(SKILLS).map(k => [k, Math.round(num(obj(r.xp)[k], 0, 1e6, 0))])),
    today: day(t.d) && tasks.has(t.id) ? { d: t.d, id: t.id, done: t.done === true } : null,
    run: pick(r.run, k => tasks.has(k), v => ({ before: num(obj(v).before, 0, 10, 5), fear: str(obj(v).fear), when: str(obj(v).when, 200) })),
    log: arr(r.log).filter(l => day(l.d) && tasks.has(l.id)).map(l => ({ d: l.d, id: l.id, before: num(l.before, 0, 10, 5), after: num(l.after, 0, 10, 5), fear: str(l.fear), came: ["no", "part", "yes"].includes(l.came) ? l.came : "", note: str(l.note, 1000), done: l.done === true })),
    lessons: pick(r.lessons, k => lessons.has(k), day), chats: pick(r.chats, k => chats.has(k), v => num(v, 1, 9999, 1)),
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
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!saveFailed) toast("This browser isn't letting me save. Make a backup under You."); saveFailed = true; } }

/* ---------- rules ---------- */
const byId = id => QUESTS.find(q => q.id === id) || MISSIONS.find(m => m.id === id);
const level = xp => { let n = 1, left = xp, need = 50; while (left >= need) { left -= need; n++; need = 50 + (n - 1) * 25; } return { n, left, need }; };
const totalXp = () => Object.values(S.xp).reduce((a, b) => a + b, 0);
const TIERS = [["Bronze", 0], ["Silver", 300], ["Gold", 900], ["Prism", 2000]];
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
  save();
  const b = level(S.xp[k]).n, up = tier() > t ? `Your card is now ${TIERS[tier()][0]}!` : b > a ? `${SKILLS[k].who} reached level ${b}!` : "";
  jingle(won || up);
  return `<div class="loot"><span class="k-${k}">+${xp} ${SKILLS[k].name}</span><span>${NOTE}+${xp}</span>${hit ? `<span>${esc(BOSSES[i][0])} −${hit}</span>` : ""}</div>${up ? `<p class="big mid">${esc(up)}</p>` : ""}
  ${won ? `<section class="panel won"><div>${monster(i, 1)}</div><div><h3>${esc(BOSSES[i][0])} is gone</h3><p>${esc(BOSSES[i][2])} You get ${BOSS_PRIZE} notes.</p></div></section>` : ""}
  ${!ready && S.chest !== d && goalsFor(d, acts()).every(g => g.done) ? '<p class="big mid">All three goals done. Your chest is waiting under Today.</p>' : ""}${S.lock ? unlockLink("alt") : ""}`;
}
/* Tells the iPhone shortcut that today is done. The date goes along, so yesterday's key doesn't work. */
const unlockLink = (cls = "") => `<a class="btn ${cls}" href="shortcuts://run-shortcut?name=Hardop%20done&input=text&text=${ymd()}">Unlock my apps</a>`;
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
  return [["c", 1, q, "First quest"], ["c", 5, q, "5 quests"], ["c", 25, q, "25 quests"], ["c", 50, q, "50 quests"], ["p", 1, t, "First talk"], ["p", 10, t, "10 talks"], ["w", 1, c, "First chat"], ["w", 8, c, "Every chat"], ["s", 6, l, "6 lessons"], ["s", 24, l, "Every lesson"], ["c", 5, w, "5 times easier than feared"], ["p", 7, streak().n, "7 days"], ["p", 30, streak().n, "30 days"], ["s", 1, S.wins.length, "First monster"], ["s", 8, S.wins.length, "8 monsters"], ["w", 6, S.town.length, "6 places awake"], ["w", 12, S.town.length, "Whole town awake"]];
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
const VIEW = {
  today() {
    const q = todayQuest(), r = S.run[q.id], done = S.today.done, st = streak(), now = ymd(), l = nextLesson(), who = SKILL_CAST[q.k];
    const monday = shift(now, -((new Date().getDay() + 6) % 7)), open = MISSIONS.filter(m => S.run[m.id]);
    const last = S.log[S.log.length - 1];
    return `<div class="top"><div class="logo">Hardop</div><button class="pill" data-a="calm">I'm nervous</button></div>
    <section class="panel hero">${done ? scene(PLACE_FOR[q.k], [who, who === "bolt" ? "mello" : "bolt"], ["happy", "happy"]) : scene(PLACE_FOR[q.k], [who], [r ? "talk" : "happy"], r ? "You can do this shaky." : "")}<div>
      ${done ? `<h1>That's today's quest</h1><p>${last && last.done ? (last.before > last.after ? `You expected a ${last.before}, it was a ${last.after}. Remember that next time.` : last.after > last.before ? "It was harder than you expected, and you still did it." : "It went about as you expected, and you did it.") : "You tried, and that counts as practice."}</p><button class="btn" data-a="more">Give me another one</button>`
      : `${tag(q.k)}<h1 style="font-size:clamp(24px,6.4vw,34px)">${esc(q.title)}</h1><p>${esc(q.tip)}</p>
      ${r ? `${r.when ? `<p><b>Your plan:</b> ${esc(r.when)}</p>` : ""}<button class="btn" data-a="finish" data-v="${q.id}">I'm back, let's compare</button><button class="link" data-a="unrun" data-v="${q.id}">Cancel this attempt</button>`
      : `<button class="btn" data-a="begin" data-v="${q.id}">I'm going to do this</button><div class="row three">${q.lvl > 1 ? btn("Smaller", "swap", -1, "alt") : ""}${btn("Different", "swap", 0, "alt")}${q.lvl < 5 ? btn("Bigger", "swap", 1, "alt") : ""}</div>`}`}
    </div></section>
    ${gameToday(now, st.n)}
    ${open.map(m => `<section class="panel"><span class="tag">Mission in progress</span><h3>${esc(m.title)}</h3><p>${esc(m.tip)}</p><button class="btn" data-a="finish" data-v="${m.id}">I'm back, let's compare</button></section>`).join("")}
    <section class="panel"><h2>${st.n ? `${plural(st.n, "day")} in a row` : "Your week"}</h2><div class="week">${"MTWTFSS".split("").map((n, i) => { const d = shift(monday, i); return `<div><div class="day ${S.days[d] ? "on" : st.rest.has(d) ? "rest" : ""} ${d === now ? "now" : ""} ${d > now ? "off" : ""}" role="img" aria-label="${nice(d)}${S.days[d] ? ", practised" : ""}">${S.days[d] ? icon("check") : n}</div></div>`; }).join("")}</div><p class="mute">Anything you do here counts. You can miss one day a week without losing your streak.</p></section>
    ${l ? `<button class="panel item" data-a="lesson" data-v="${l.id}" style="display:flex;padding:14px 20px"><span style="width:58px;flex:none">${avatar(SKILL_CAST[l.k])}</span><span>${esc(l.title)}<small>Next lesson, about two minutes</small></span>${icon("next")}</button>` : ""}`;
  },
  learn() {
    const up = nextLesson();
    return `<div class="top"><h1>Learn</h1></div>${COURSES.map(c => {
      const all = c.chapters.flatMap(h => h.lessons), n = all.filter(l => S.lessons[l.id]).length;
      return `<section class="panel course k-${c.k}"><div class="chead"><div><h2>${esc(c.title)}</h2><div class="bar" role="img" aria-label="${n} of ${all.length} lessons done"><i style="width:${n / all.length * 100}%"></i></div></div>${avatar(SKILL_CAST[c.k], n === all.length ? "happy" : "calm")}</div>
      ${c.chapters.map(h => `<div class="list"><div class="chap">${esc(h.title)}</div>${h.lessons.map((l, i) => `<button class="item ${l === up ? "upnext" : ""}" data-a="lesson" data-v="${l.id}"><span class="dot ${S.lessons[l.id] ? "done" : ""}">${S.lessons[l.id] ? icon("check") : i + 1}</span><span>${esc(l.title)}${l === up ? "<small>Up next</small>" : ""}</span></button>`).join("")}
      <button class="item" data-a="mission" data-v="${h.mission.id}"><span class="dot ${doneTask(h.mission.id) ? "done" : ""}">${icon(doneTask(h.mission.id) ? "check" : "today")}</span><span>${esc(h.mission.title)}<small>${S.run[h.mission.id] ? "In progress" : "Mission, out in the real world"}</small></span></button></div>`).join("")}</section>`; }).join("")}
    <section class="panel"><h2>Where this comes from</h2><p>The lessons lean on published research and on how therapists treat social anxiety. The texts are written for this app.</p><div class="list">${SOURCES.map(([a, b, u]) => `<a class="item" style="color:inherit;text-decoration:none" href="${u}" target="_blank" rel="noopener"><span></span><span>${a}<small>${b}</small></span>${icon("next")}</a>`).join("")}</div></section>`;
  },
  practice() {
    return `<div class="top"><h1>Practice</h1></div>
    <section class="panel"><h2>Talk out loud</h2><p>Pick a topic and talk for a minute. Listen back and get one thing to keep and one thing to try.</p>
    <div class="chips" role="group" aria-label="Topic group">${Object.keys(PROMPTS).filter(c => S.dating || c !== "Dating").map(c => `<button class="chip" data-a="cat" data-v="${c}" aria-pressed="${c === cat}">${c}</button>`).join("")}</div>
    ${btn("Give me a topic", "talk")}<p class="mute">${S.talks.length ? `${plural(S.talks.length, "talk")} so far, ${plural(Math.max(1, Math.round(S.talks.reduce((a, t) => a + t.secs, 0) / 60)), "minute")} of speaking.` : "Your recording is never saved. It's gone when you close the screen."}</p></section>
    <section class="panel"><h2>Practice chats</h2><p>Awkward moments with nothing at stake. Pick the wrong answers too, they're often the funniest.</p><div class="list">${CHATS.filter(c => S.dating || c.k !== "s").map(c => `<button class="item k-${c.k}" data-a="chat" data-v="${c.id}"><span style="width:52px;flex:none">${avatar(SKILL_CAST[c.k], S.chats[c.id] ? "happy" : "calm")}</span><span>${esc(c.title)}<small>${esc(c.who)}</small></span>${S.chats[c.id] ? `<span class="dot done">${icon("check")}</span>` : icon("next")}</button>`).join("")}</div></section>`;
  },
  town() {
    const n = S.town.length, next = TOWN.filter(b => !S.town.includes(b.id)).sort((a, b) => a.price - b.price);
    return `<div class="top"><h1>Town</h1><span class="pill" aria-label="${S.notes} notes">${NOTE}${S.notes}</span></div>
    <section class="panel hero">${townScene(S.town)}<div><h2>${n === 0 ? "This town has gone silent" : n === TOWN.length ? "The whole town is awake" : `${n} of ${TOWN.length} places awake`}</h2><p>${n === 0 ? "Nobody dares to say anything any more. Every time you practise you earn notes. Use them to bring the sound back, place by place." : n === TOWN.length ? "Listen to that. You did this, out loud. Notes keep coming in for the next thing we build." : `Last heard: ${esc(TOWN.find(b => b.id === S.town[S.town.length - 1]).sound.replace(/\.$/, ""))}.`}</p></div></section>
    ${next.length ? `<section class="panel"><h2>Wake up the next place</h2><div class="list">${next.map(b => `<div class="item"><span class="thumb">${townIcon(b)}</span><span>${esc(b.name)}<small>${esc(b.sound)}</small></span><button class="buy" data-a="buy" data-v="${b.id}" ${S.notes < b.price ? "disabled" : ""} aria-label="Wake up ${esc(b.name)} for ${b.price} notes">${NOTE}${b.price}</button></div>`).join("")}</div></section>` : ""}
    ${S.wins.length ? `<section class="panel"><h2>Monsters you beat</h2><div class="badges">${[...new Set(S.wins.map(bossOf))].map(i => { const c = S.wins.filter(w => bossOf(w) === i).length; return `<div class="badge"><span style="width:84px">${monster(i, 1)}</span>${esc(BOSSES[i][0])}${c > 1 ? `<small>${c} times</small>` : ""}</div>`; }).join("")}</div></section>` : ""}`;
  },
  you() {
    const t = tier(), total = totalXp(), nx = TIERS[t + 1], st = streak(), now = ymd(), best = Object.keys(SKILLS).reduce((a, b) => S.xp[b] > S.xp[a] ? b : a);
    const cmp = S.log.filter(l => l.done).slice(-8).reverse(), all = S.log.filter(l => l.done), easier = all.filter(l => l.before > l.after).length, feared = S.log.filter(l => l.fear && l.came), no = feared.filter(l => l.came === "no").length;
    const start = shift(now, -28 - ((new Date().getDay() + 6) % 7));
    const days = []; for (let d = start; d <= shift(now, 6 - ((new Date().getDay() + 6) % 7)); d = shift(d, 1)) days.push(d);
    return `<div class="top"><h1>${S.name ? esc(S.name) : "You"}</h1><button class="round" data-a="settings" aria-label="Settings">${icon("gear")}</button></div>
    <div class="card m${t}"><div>${scene("stage", [SKILL_CAST[best]], ["happy"])}<div class="in"><div class="hd"><h2>${TIERS[t][0]}</h2><b>${total} XP</b></div>
    ${Object.keys(SKILLS).map(k => { const l = level(S.xp[k]); return `<div class="stat k-${k}"><span>${SKILLS[k].name}</span><div class="bar"><i style="width:${l.left / l.need * 100}%"></i></div><span>Level ${l.n}</span></div>`; }).join("")}</div></div></div>
    <p style="text-align:center;font-weight:600">${nx ? `${nx[1] - total} XP to ${nx[0]}` : "The highest card there is"}</p>
    <section class="panel"><h2>${all.length ? `Easier than expected ${easier} out of ${plural(all.length, "time")}` : "Fear against reality"}</h2>
    ${cmp.length ? `<p class="tag" style="gap:16px"><span>○ how hard you expected</span><span>● how hard it was</span></p>${cmp.map(l => `<div class="gap"><small>${esc(byId(l.id).title)}</small><div class="t" role="img" aria-label="Expected ${l.before}, was ${l.after}"><i style="left:${4 + Math.min(l.before, l.after) * 9.2}%;width:${Math.abs(l.before - l.after) * 9.2}%"></i><b style="left:${4 + l.before * 9.2}%"></b><b class="a" style="left:${4 + l.after * 9.2}%"></b></div></div>`).join("")}${feared.length ? `<p>You wrote down a fear ${plural(feared.length, "time")}. ${no === feared.length ? "None of them came true." : `${no} of them didn't come true.`}</p>` : ""}` : `<p>Before each quest you guess how hard it will be. Afterwards you fill in how it really was. Your first comparison shows up here.</p>`}</section>
    <section class="panel"><h2>${st.n ? `${plural(st.n, "day")} in a row` : "The last weeks"}</h2><div class="week">${"MTWTFSS".split("").map(x => `<span>${x}</span>`).join("")}${days.map(d => `<div class="day ${S.days[d] ? "on" : st.rest.has(d) ? "rest" : ""} ${d === now ? "now" : ""} ${d > now ? "off" : ""}" role="img" aria-label="${nice(d)}${S.days[d] ? ", practised" : ""}">${Number(d.slice(8))}</div>`).join("")}</div></section>
    <section class="panel"><h2>Badges</h2><div class="badges">${BADGES().map(([k, n, v, label]) => `<div class="badge k-${k} ${v >= n ? "" : "no"}"><b>${n}</b>${label}${v >= n ? "" : `<small>${v} of ${n}</small>`}</div>`).join("")}</div></section>
    ${S.log.length ? `<section class="panel"><h2>Diary</h2>${S.log.map((l, i) => [l, i]).slice(-15).reverse().map(([l, i]) => `<div class="log"><small>${nice(l.d)}${l.done ? "" : ", tried"}</small><h3>${esc(byId(l.id).title)}</h3>${l.fear ? `<p>Feared: ${esc(l.fear)}</p>` : ""}${l.note ? `<p>What happened: ${esc(l.note)}</p>` : ""}<button class="link" style="justify-self:start" data-a="del" data-v="${i}">Delete</button></div>`).join("")}</section>` : ""}`;
  },
};
/* Goals, monster and app lock on the Today tab. */
function gameToday(now, days) {
  const g = goalsFor(now, acts()), all = g.every(x => x.done), got = S.chest === now, m = boss(), i = bossOf(m.w), B = BOSSES[i], left = BOSS_HP - m.dmg;
  return `<section class="panel"><h2>${got ? "Chest opened" : all ? "Your chest is ready" : "Three goals, one chest"}</h2><div class="goals"><div class="list">${g.map(x => `<div class="goal"><span class="dot ${x.done ? "done k-c" : ""}">${x.done ? icon("check") : `${x.n}/${x.need}`}</span>${x.text}</div>`).join("")}</div><div class="chest ${all && !got ? "ready" : ""}">${chestArt(got)}</div></div>${got ? '<p class="mute">Tomorrow there are three new goals and a new chest.</p>' : all ? btn("Open the chest", "chest") : ""}</section>
  <section class="panel"><div class="fight"><div>${monster(i, m.dmg / BOSS_HP)}</div><div><small>This week's monster</small><h2>${esc(B[0])}</h2><p>${left ? `“${esc(B[1])}”` : esc(B[2])}</p></div></div>${left ? `<div class="hp"><div class="bar" role="img" aria-label="${left} of ${BOSS_HP} strength left"><i style="width:${left / BOSS_HP * 100}%"></i></div><b>${left}</b></div><p class="mute">Everything you practise makes it weaker. Beat it before Monday for ${BOSS_PRIZE} notes.</p>` : `<p class="mute">Beaten. A new one shows up on Monday.</p>`}</section>
  <section class="panel"><h2>${!S.lock ? "Lock your apps until you've practised" : didToday() ? "You've earned your apps" : "Your apps are waiting"}</h2><p>${!S.lock ? "Instagram stays closed until you've done one thing here. You set it up once on your iPhone." : didToday() ? "Tap once and they work again until midnight." : "Do one thing in Hardop today. A lesson takes two minutes."}</p>${!S.lock ? btn("Set up the lock", "lock", "", "alt") : `${didToday() ? unlockLink() : ""}<button class="link" data-a="lock">Lock settings</button>`}</section>`;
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
  dlg.innerHTML = `<div class="dlg"><div class="dtop">${F.type === "intro" ? "" : `<button class="round" data-a="close" aria-label="Close">${icon("x")}</button>`}${progress === null ? "" : `<div class="bar" role="img" aria-label="${Math.round(progress * 100)}% done"><i style="width:${progress * 100}%"></i></div>`}</div><div class="grow ${start ? "start" : ""}">${html[0]}</div>${html[1] || ""}</div>`;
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
  show([`<div style="width:min(240px,60vw);margin:auto">${avatar(SKILL_CAST[k], "happy")}</div><h1 style="text-align:center">${esc(title)}</h1><p class="big" style="text-align:center">${esc(text)}</p>${loot}${confetti()}`, btn("Done", "close")]);
}

/* First visit */
const FIRST = [["Looking at people and saying hi", 1], ["Asking a stranger something", 2], ["Starting a conversation", 3], ["Saying no, or walking up to a group", 4], ["Speaking in front of people", 5]];
function intro() {
  const s = F.step;
  if (s === 0) show([`<div class="pic">${scene("party", ["mello", "bolt", "flo"], ["happy", "talk", "happy"], "Say it out loud.")}</div><h1>Get used to being heard</h1><p class="big">One small real-life challenge a day, short lessons, and a safe place to practise talking.</p><p>Free, no account. Everything you write stays on this device.</p>`, btn("Let's start", "istep")]);
  if (s === 1) show([`<h2>What should we call you?</h2><label class="field"><span class="mute on">Your name, or leave it empty</span><input type="text" id="iname" maxlength="30" autocomplete="given-name" value="${esc(S.name)}" style="background:var(--panel)"></label><label class="tick"><input type="checkbox" id="idate" ${S.dating ? "checked" : ""}>Include dating quests and chats</label>`, btn("Next", "istep")], { progress: .33 });
  if (s === 2) show([`<h2>What feels a bit scary, but possible this week?</h2>${FIRST.map(([t, n]) => `<button class="opt" data-a="ilvl" data-v="${n}">${t}</button>`).join("")}<p>Your quests start here. They get bigger or smaller depending on how it goes.</p>`], { progress: .66 });
  if (s === 3) show([`<h2>This is practice, not therapy</h2><p class="big">Being nervous around people is very normal, and practice helps many people.</p><p>Does fear keep you away from school, work or friends, or do you feel low most days? Then talk to your doctor as well. Social anxiety is very treatable.</p><p>Thinking about suicide? In the Netherlands call 113 or 0800-0113 (free, day and night). Elsewhere, <a href="https://findahelpline.com" target="_blank" rel="noopener" style="color:inherit">findahelpline.com</a> lists help near you.</p>`, btn("Show me my first quest", "idone")], { progress: 1 });
}

/* Lesson */
function lesson() {
  const { l, step } = F, n = l.cards.length + 1;
  if (step < l.cards.length) {
    const [text, moods, say] = l.cards[step];
    return show([`${step ? "" : `<h1 style="font-size:clamp(26px,7vw,36px)">${esc(l.title)}</h1>`}<div class="pic">${scene(l.bg, l.cast, moods, say)}</div><p class="big" aria-live="polite">${esc(text)}</p>`, `<div class="row">${step ? btn("Back", "lprev", "", "alt") : ""}${btn("Next", "lnext")}</div>`], { progress: step / n });
  }
  const a = F.answer;
  show([`<h2>${esc(l.q)}</h2>${F.opts.map(o => `<button class="opt ${a === null ? "" : o === 0 ? "yes" : "no"}" data-a="lans" data-v="${o}" ${a === null ? "" : "disabled"}>${esc(l.opts[o])}</button>`).join("")}${a === null ? "" : `<div class="panel" role="status"><h3>${a === 0 ? "Exactly" : "Not quite, but it's a common thought"}</h3><p>${esc(l.why)}</p></div>`}`, a === null ? btn("Back", "lprev", "", "alt") : btn("Finish", "ldone")], { progress: step / n });
}

/* Quest: guess first, do it, compare */
function begin() {
  const { q } = F;
  show([`<h2>${esc(q.title)}</h2>${q.mission ? `<p>${esc(q.tip)}</p>` : ""}<section class="panel"><label class="field" for="before">How hard do you think this will be?</label><div class="row" style="align-items:center;flex-wrap:nowrap"><span class="num" id="bnum" style="width:62px">5</span><input type="range" id="before" min="0" max="10" value="5" data-num="bnum"></div><div class="scale"><span>Easy</span><span>Terrifying</span></div>
  <label class="field">What are you afraid will happen?<textarea id="fear" maxlength="600" placeholder="For example: they'll think I'm strange"></textarea></label><label class="field">When and where will you do it?<input type="text" id="when" maxlength="200" placeholder="After lunch, at the supermarket"></label></section><p>You can leave the text empty. But a written guess is much harder for your memory to change later.</p>`, btn("Off I go", "run", q.id)], { start: true });
}
function finish() {
  const { q } = F, r = S.run[q.id];
  if (F.step === 0) return show([`<h2>${esc(q.title)}</h2><p class="big">How did it go?</p><button class="opt" data-a="did" data-v="1">I did it</button><button class="opt" data-a="did" data-v="0">I tried, but backed out</button><button class="opt" data-a="close">I haven't been yet</button>`]);
  show([`<h2>${F.did ? "Now compare" : "Backing out is information too"}</h2><section class="panel"><p>Your guess was <b>${r.before} out of 10</b>.</p><label class="field" for="after">How hard was it really?</label><div class="row" style="align-items:center;flex-wrap:nowrap"><span class="num" id="anum" style="width:62px">5</span><input type="range" id="after" min="0" max="10" value="5" data-num="anum"></div><div class="scale"><span>Easy</span><span>Terrifying</span></div>
  ${r.fear ? `<p>You were afraid of: <b>${esc(r.fear)}</b></p><div class="field" role="group" aria-label="Did it happen?">Did that happen?<div class="chips" style="margin:0;padding:4px 0">${[["no", "No"], ["part", "A little"], ["yes", "Yes"]].map(([v, t]) => `<button class="chip" data-a="came" data-v="${v}" aria-pressed="false">${t}</button>`).join("")}</div></div>` : ""}
  <label class="field">${F.did ? "What actually happened?" : "What stopped you?"}<textarea id="note" maxlength="1000" placeholder="${F.did ? "One sentence is enough" : "One sentence, no judgement"}"></textarea></label></section>`, btn("Save", "fsave")], { start: true });
}
function saveQuest() {
  const { q, did, came = "" } = F, r = S.run[q.id], after = Number($("after").value), note = $("note").value.trim();
  S.log.push({ d: ymd(), id: q.id, before: r.before, after, fear: r.fear, came, note, done: did });
  delete S.run[q.id];
  if (!q.mission) S.lvl = clamp(S.lvl + (!did || after >= 8 ? -.5 : after <= 4 ? .5 : 0), 1, 5);
  if (S.today && S.today.id === q.id) S.today.done = true;
  finale(q.k, did ? (q.mission ? 30 : 15 + q.lvl * 5) : 5, "q", did ? "You did that!" : "You showed up", !did ? "Trying and backing out still teaches you where the edge is. The next quest will be a bit smaller." : came === "no" ? "And what you were afraid of didn't happen. Let that sink in for a second." : after < r.before ? `You expected a ${r.before} and it was a ${after}. Your fear was exaggerating.` : came === "yes" ? "It happened, and you're still here. That's worth knowing too." : "It wasn't easy, and you did it anyway. That's what courage is.");
}

/* Practice chat */
function chat() {
  const { c } = F, t = c.turns[F.step];
  if (F.step >= c.turns.length) {
    const max = c.turns.length * 2;
    return show([`<h2>Now in your own words</h2><p class="big">${esc(c.own)}</p><textarea id="own" aria-label="Your sentence" maxlength="600" style="background:var(--panel)">${esc(F.own)}</textarea>${F.model ? `<section class="panel"><h3>Check your own sentence</h3>${c.checks.map((x, i) => `<label class="tick"><input type="checkbox" id="ck${i}">${esc(x)}</label>`).join("")}<p class="mute">One way to say it: ${esc(c.model)}</p></section>` : ""}`,
      F.model ? btn("Finish", "cdone") : `<div class="row">${btn("Skip", "cdone", "", "alt")}${btn("Check it", "cmodel")}</div>`], { progress: .95, start: true });
  }
  const said = F.said;
  show([`${F.step || said !== null ? "" : `<div class="pic">${scene(c.bg, [SKILL_CAST[c.k]], ["talk"])}</div><h2>${esc(c.title)}</h2><p>${esc(c.goal)}</p>`}<div class="chat"><small class="mute on">${esc(c.who)}</small>${F.past.map(m => `<div class="msg ${m[0]}">${m[1]}</div>`).join("")}</div>`,
    said === null ? `<div class="list" style="gap:10px">${F.opts.map(o => `<button class="opt" data-a="csay" data-v="${o}">${esc(t[1][o][0])}</button>`).join("")}</div>` : btn(F.step + 1 < c.turns.length ? "Go on" : "Your turn", "cnext")], { progress: F.step / (c.turns.length + 1), start: true });
  if (F.step || said !== null) dlg.scrollTop = dlg.scrollHeight;
}
function chatTurn() { F.said = null; F.opts = shuffle([0, 1, 2]); const t = F.c.turns[F.step]; if (t) F.past.push(["", esc(t[0])]); chat(); }

/* Talking */
let mic = null;
const canHear = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
function newTopic() { const all = PROMPTS[cat].filter(p => p !== F.p); F.p = shuffle(all)[0]; }
function talkStart() {
  show([`<div class="mic">${avatar("tor", "calm")}</div><h1 style="text-align:center;font-size:clamp(26px,7vw,38px)">${esc(F.p)}</h1><button class="link" data-a="topic">Another topic</button>
  <section class="panel"><label class="field">How long?<select id="secs">${[30, 60, 120].map(n => `<option value="${n}" ${n === F.secs ? "selected" : ""}>${n < 60 ? n + " seconds" : plural(n / 60, "minute")}</option>`).join("")}</select></label>
  ${canHear() ? `<label class="tick"><input type="checkbox" id="words" ${S.words ? "checked" : ""}>Write down what I say and count filler words</label><p class="mute">Your browser does this. Some browsers send the sound to Google or Apple for it. Leave it off and everything stays on your device.</p><label class="field">Language I speak<select id="lang"><option value="en">English</option><option value="nl" ${S.lang === "nl" ? "selected" : ""}>Dutch</option></select></label>` : ""}</section>`, btn("Start talking", "rec")], { start: true });
}
async function record() {
  const f = F, secs = F.secs = Number($("secs").value);
  if ($("words")) { S.words = $("words").checked; S.lang = $("lang").value; save(); }
  f.type = "rec";
  let stream = null, why = "";
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { why = e && e.name === "NotFoundError" ? "No microphone found." : "The microphone isn't available here."; }
  if (F !== f) { stream && stream.getTracks().forEach(t => t.stop()); return; } // closed while the browser was asking
  const m = mic = { stream, levels: [], chunks: [], text: "", t0: performance.now(), now: 0 };
  show([`<h1 style="text-align:center;font-size:clamp(24px,6.4vw,34px)">${esc(f.p)}</h1><div class="mic">${avatar("tor", "talk")}</div><p class="clock" id="clock">0:00</p>${stream ? "" : `<p style="text-align:center">${why} You can still practise with the timer.</p>`}`, btn("I'm done", "stop")]);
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
  if (m.now < 5) { stopMic(); f.type = "talk"; talkStart(); return toast("That was very short. Give yourself at least five seconds."); }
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
    f.type = "talk"; if (f.url) { URL.revokeObjectURL(f.url); f.url = null; } talkStart(); return toast("I couldn't hear anything. Is your microphone muted?");
  }
  const r = feedback({ secs, sound, text, lang: S.lang });
  S.talks.push({ d: ymd(), p: f.p, secs: Math.round(secs) });
  const loot = reward("p", secs < 20 ? 5 : 15, "t");
  let shown = "", at = 0; for (const h of r.hits) { if (h.i < at) continue; shown += esc(text.slice(at, h.i)) + `<mark>${esc(text.slice(h.i, h.i + h.n))}</mark>`; at = h.i + h.n; } shown += esc(text.slice(at));
  const facts = [[clock(secs), "talked"]];
  if (sound) facts.push([sound.pauses, "pauses of a second or more"], [`${sound.long.toFixed(1)} s`, "longest silence"]);
  if (r.wpm) facts.push([r.wpm, "words a minute. Relaxed talking is about 110 to 160"]);
  if (r.words) facts.push([r.fill, "filler words"], [r.soft, "softeners, like sorry or maybe"]);
  f.type = "talked";
  show([`<h1 style="font-size:clamp(26px,7vw,36px)">${esc(f.p)}</h1>${f.url ? `<audio controls src="${f.url}"></audio>` : ""}<section class="panel"><h3>Keep doing</h3><p>${esc(r.good)}</p><h3>Try next time</h3><p>${esc(r.next)}</p></section><section class="panel"><div class="facts">${facts.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("")}</div>${sound ? "" : `<p class="mute">Without a microphone I can only time you.</p>`}${r.words ? `<p>${shown}</p><p class="mute">The transcript can contain mistakes, and browsers often leave out "um" and "uh" by themselves.</p>` : wanted ? `<p class="mute">No transcript this time. Some phones can't record and write along at once.</p>` : ""}</section>${loot}`, `<div class="row">${btn("Same topic again", "again", "", "alt")}${btn("Done", "close")}</div>`], { start: true });
}

/* Settings, calm, data */
function settings() {
  show([`<h2>Settings</h2><section class="panel"><label class="field">Your name<input type="text" id="sname" maxlength="30" value="${esc(S.name)}"></label><label class="field">Quest size<select id="slvl">${["Tiny", "Small", "Medium", "Big", "Huge"].map((t, i) => `<option value="${i + 1}" ${Math.round(S.lvl) === i + 1 ? "selected" : ""}>${t}</option>`).join("")}</select></label><label class="tick"><input type="checkbox" id="sdate" ${S.dating ? "checked" : ""}>Include dating quests and chats</label><label class="tick"><input type="checkbox" id="ssound" ${S.sound ? "checked" : ""}>Play a sound when I finish something</label>${btn("Save", "ssave")}</section>
  <section class="panel"><h3>Daily reminder</h3><p>This makes a repeating event for your own calendar app, which will give you the nudge.</p><label class="field">Time<input type="time" id="rtime" value="17:00"></label>${btn("Add to calendar", "ics", "", "alt")}</section>
  <section class="panel"><h3>Your data</h3><p>Everything is stored only in this browser. Clear your browser data and it's gone, so make a backup now and then.</p><div class="row">${btn("Save backup", "backup", "", "alt")}${btn("Copy backup", "copy", "", "alt")}</div><label class="field">Put a backup back<input type="file" id="restore" accept="application/json,.json"></label>${btn("Erase everything", "wipe", "", "alt")}</section>
  <section class="panel"><h3>Need more than practice?</h3><p>If fear keeps you from things that matter, talk to your doctor. In the Netherlands you can call 113 or 0800-0113, day and night, if you're thinking about suicide. Elsewhere: <a href="https://findahelpline.com" target="_blank" rel="noopener" style="color:inherit">findahelpline.com</a>.</p></section>`], { start: true });
}
function lockSetup() {
  const steps = (...a) => `<ol>${a.map(x => `<li>${x}</li>`).join("")}</ol>`;
  show([`<h2>Lock your apps</h2><p class="big">Open Instagram before you've practised, and your iPhone sends you back to your home screen.</p><p>A website isn't allowed to block apps. Your iPhone's own Shortcuts app can, and you set it up once.</p>
  <section class="panel"><h3>1. Make the key</h3>${steps("Open <b>Shortcuts</b>, tap <b>+</b> and name the shortcut exactly <b>Hardop done</b>.", "Add the action <b>Text</b>. Put the variable <b>Shortcut Input</b> in it.", "Add <b>Save File</b>. Turn off <b>Ask Where to Save</b>, choose the <b>Shortcuts</b> folder, use the file name <b>hardop.txt</b> and turn on <b>Overwrite If File Exists</b>.")}</section>
  <section class="panel"><h3>2. Make the lock</h3>${steps("In Shortcuts, open <b>Automation</b>, tap <b>+</b> and choose <b>App</b>.", "Choose the apps that distract you, then <b>Is Opened</b> and <b>Run Immediately</b>. Leave out apps you may need in a hurry, like phone, messages, maps and your bank.", "Make a new blank automation. Add <b>Get File from Folder</b>: the Shortcuts folder, path <b>hardop.txt</b>, with <b>Error If Not Found</b> off.", "Add <b>Get Text from Input</b>.", "Add <b>Format Date</b> for the current date, with the custom format <b>yyyy-MM-dd</b>.", "Add <b>If</b>: the <b>Text</b> from the file <b>contains</b> the <b>Formatted Date</b>. Leave that part empty.", "Under <b>Otherwise</b>, add <b>Show Notification</b> with “First Hardop”, and then <b>Go to Home Screen</b>.")}</section>
  <section class="panel"><h3>3. Try it</h3><p>Open a locked app: you should land on your home screen. Do one exercise here, tap <b>Unlock my apps</b>, and open it again. The names of the steps can differ a little between iOS versions.</p><p>You stay in charge. To stop, turn the automation off in Shortcuts.</p></section>
  <section class="panel"><h3>Android?</h3><p>Android has no built-in version of this. Your goals, chest and monster work the same.</p></section>`, S.lock ? btn("Hide the unlock button", "lockoff", "", "alt") : btn("It's set up", "lockon")], { start: true });
}
function calm() {
  show([`<h2>Shaky is fine. You can go anyway.</h2><p>In through your nose while the circle grows, about four seconds. Out slowly while it shrinks, about six.</p><div class="breath" aria-hidden="true">Breathe</div><section class="panel"><h3>Then look outward</h3><p>Name three things you see and two sounds you hear. After that, pick one thing about the other person you'd like to know.</p><h3>And your first sentence?</h3><p>You only need that one. The rest comes when they answer.</p></section>`, btn("I'm ready", "close")], { start: true });
}
function download(name, type, text) {
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}
function calendar(time) {
  const now = new Date(), d = ymd(now).replace(/-/g, ""), t = time.replace(":", "") + "00", stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hardop//EN", "BEGIN:VEVENT", `UID:hardop-${now.getTime()}@hardop`, `DTSTAMP:${stamp}`, `DTSTART:${d}T${t}`, "DURATION:PT5M", "RRULE:FREQ=DAILY", "SUMMARY:Hardop: today's quest", "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hardop: today's quest", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

/* ---------- actions ---------- */
let sure = null;
/* First tap asks, second tap does it. */
function confirmTap(el, key) { if (sure === key) { sure = null; return true; } sure = key; el.textContent = "Tap again to delete"; setTimeout(() => { if (sure === key) sure = null; }, 4000); return false; }
const DO = {
  close: closeAll,
  istep() { if (F.step === 1) { S.name = $("iname").value.trim(); S.dating = $("idate").checked; save(); } F.step++; intro(); },
  ilvl(v) { S.lvl = Number(v); F.step = 3; intro(); },
  idone() { S.ready = true; S.today = null; save(); goToday(); },
  calm() { F = { type: "calm" }; calm(); },
  swap(v) { const q = byId(S.today.id), n = pickQuest(q.lvl + Number(v), q.id); if (Number(v)) S.lvl = n.lvl; S.today = { d: ymd(), id: n.id, done: false }; save(); render(); },
  more() { S.today = { d: ymd(), id: pickQuest(S.lvl, S.today.id).id, done: false }; save(); render(true); },
  chest() { const d = ymd(); if (S.chest === d || !goalsFor(d, acts()).every(g => g.done)) return render(); const n = chestSize(d, streak().n); S.chest = d; S.notes += n; save(); jingle(true); F = { type: "end" };
    show([`<div style="width:min(240px,60vw);margin:auto">${chestArt(true)}</div><h1 class="mid">${n} notes</h1><p class="big mid">${streak().n > 1 ? `That includes a bonus for ${streak().n} days in a row.` : "Come back tomorrow and the next chest has a streak bonus."}</p>${confetti()}`, `<div class="row">${btn("Close", "close", "", "alt")}${btn("To my town", "totown")}</div>`]); },
  totown() { closeAll(); location.hash = "town"; },
  buy(id) { const b = TOWN.find(x => x.id === id); if (!b || S.town.includes(id) || S.notes < b.price) return; S.notes -= b.price; S.town.push(id); save(); jingle(true); F = { type: "end" };
    const p = PEOPLE.find(x => x[3] === S.town.length), who = p && Object.values(SKILLS).find(k => k.who.toLowerCase() === p[0]).who;
    show([`<div style="width:min(230px,56vw);margin:auto">${townIcon(b)}</div><h1 class="mid">${esc(b.name)} is awake</h1><p class="big mid">You hear: ${esc(b.sound)}</p>${who ? `<p class="mid"><b>${who} moved into your town.</b></p>` : ""}${confetti()}`, btn("Look at my town", "close")]); },
  lock() { F = { type: "lock" }; lockSetup(); },
  lockon() { S.lock = true; save(); closeAll(); toast("The unlock button appears after your first exercise each day."); },
  lockoff() { S.lock = false; save(); closeAll(); toast("Button hidden. Turn off the automation in Shortcuts too."); },
  begin(id) { F = { type: "begin", q: byId(id) }; begin(); },
  mission(id) { S.run[id] ? DO.finish(id) : DO.begin(id); },
  run(id) { const q = byId(id); S.run[id] = { before: Number($("before").value), fear: $("fear").value.trim(), when: $("when").value.trim() }; if (!q.mission) S.today = { d: ymd(), id, done: false }; save(); goToday(); toast("Good luck. Come back when you've done it."); },
  unrun(id) { delete S.run[id]; save(); render(); },
  finish(id) { F = { type: "finish", q: byId(id), step: 0 }; finish(); },
  did(v) { F.did = v === "1"; F.step = 1; finish(); },
  came(v, el) { F.came = v; for (const b of el.parentNode.children) b.setAttribute("aria-pressed", b === el); },
  fsave: saveQuest,
  lesson(id) { F = { type: "lesson", l: LESSONS.find(l => l.id === id), step: 0, answer: null, opts: shuffle([0, 1, 2]) }; lesson(); },
  lnext() { F.step++; lesson(); }, lprev() { F.step--; lesson(); },
  lans(v) { F.answer = Number(v); lesson(); },
  ldone() { const { l } = F, again = !!S.lessons[l.id]; S.lessons[l.id] = ymd(); finale(l.k, again ? 2 : 10, "l", "Got it", again ? "Repeating things is how they stick." : "Now try to spot it once in real life."); },
  cat(v) { cat = v; render(); },
  talk() { F = { type: "talk", secs: 60 }; newTopic(); talkStart(); },
  topic() { F.secs = Number($("secs").value); if ($("words")) { S.words = $("words").checked; S.lang = $("lang").value; } newTopic(); talkStart(); },
  rec: record, stop: talkStop,
  again() { if (F.url) URL.revokeObjectURL(F.url); F = { type: "talk", secs: F.secs, p: F.p }; talkStart(); },
  chat(id) { F = { type: "chat", c: CHATS.find(c => c.id === id), step: 0, past: [], pts: 0, own: "", model: false }; chatTurn(); },
  csay(v) { const o = F.c.turns[F.step][1][v]; F.said = Number(v); F.pts += o[1]; F.past.push(["me", esc(o[0])], ["", esc(o[2])], ["fb", `<b>${["Hmm, look what happens", "Could be stronger", "Strong"][o[1]]}</b>${esc(o[3])}`]); chat(); },
  cnext() { F.step++; if (F.step < F.c.turns.length) chatTurn(); else chat(); },
  cmodel() { F.own = $("own").value; if (!F.own.trim()) { toast("Write something first, however messy."); $("own").focus(); return; } F.model = true; chat(); },
  cdone() { const { c, pts } = F, again = !!S.chats[c.id]; S.chats[c.id] = (S.chats[c.id] || 0) + 1; finale(c.k, again ? 5 : 10, "c", "Chat finished", pts >= c.turns.length * 2 - 1 ? "Clear and kind the whole way through. Now with a real person." : "Making mistakes here is free. Play it again and see what changes."); },
  settings() { F = { type: "settings" }; settings(); },
  ssave() { S.name = $("sname").value.trim(); const n = Number($("slvl").value), dating = $("sdate").checked, changed = n !== Math.round(S.lvl) || dating !== S.dating; if (n !== Math.round(S.lvl)) S.lvl = n; S.dating = dating; S.sound = $("ssound").checked; if (!dating && cat === "Dating") cat = "Everyday"; if (changed && S.today && !S.today.done && !S.run[S.today.id]) S.today = null; save(); closeAll(); toast("Saved"); },
  ics() { const t = $("rtime").value; if (!/^\d\d:\d\d$/.test(t)) return toast("Pick a time first."); download("hardop-reminder.ics", "text/calendar", calendar(t)); toast("Open the file to add it to your calendar."); },
  backup() { download(`hardop-backup-${ymd()}.json`, "application/json", JSON.stringify(S)); },
  copy() { const no = () => toast("Copying isn't allowed here."); try { navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast("Backup copied"), no); } catch { no(); } },
  wipe(v, el) { if (!confirmTap(el, "wipe")) return; S = normalize(); save(); F = { type: "intro", step: 0 }; intro(); },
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
  try { const raw = JSON.parse(await e.target.files[0].text()); if (!raw || typeof raw !== "object" || !raw.xp || !Array.isArray(raw.log)) throw 0; S = normalize(raw); save(); closeAll(); toast("Your backup is back"); }
  catch { toast("That isn't a Hardop backup."); e.target.value = ""; }
});
let shownDay = ymd();
document.addEventListener("visibilitychange", () => { if (!document.hidden && !dlg.open && ymd() !== shownDay) { shownDay = ymd(); render(); } });
addEventListener("hashchange", () => { if (dlg.open && F && F.type !== "intro") closeAll(); route(); });
addEventListener("pagehide", stopMic);
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => render());
route();
if (!S.ready) { F = { type: "intro", step: 0 }; intro(); }
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
