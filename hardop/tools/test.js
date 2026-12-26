/* Runs the app in a real browser with a fake microphone. Usage: node tools/test.js [folder for screenshots] */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, ".."), out = process.argv[2], sp = require("../speech.js");
const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
/* speech maths */
assert.equal(sp.countWords("Hello, it's me. Écht waar?"), 5);
assert.deepEqual(sp.findWords("Um, I just mean it, umbrella adjust", "en").map(h => h.type), ["fill", "soft"]);
assert.equal(sp.findWords("ik vond het zeg maar misschien leuk", "nl").length, 2);
assert.equal(sp.measureSound(Array.from({ length: 200 }, (_, i) => [i * .05, .0005])), null);
{ const L = []; for (let t = 0; t < 40; t += .05) L.push([t, t < 1 || (t > 10 && t < 12) || (t > 20 && t < 26) ? .002 : .1]); const m = sp.measureSound(L);
  assert(Math.abs(m.start - 1) < .1 && m.pauses === 2 && Math.abs(m.long - 6) < .2 && Math.abs(m.talk - 31) < .5 && m.fade > .95, JSON.stringify(m));
  const f = sp.feedback({ secs: 60, sound: m, text: "word ".repeat(80), lang: "en" }); assert(f.wpm > 115 && f.wpm < 130, f.wpm); assert.match(f.next, /longest silence was 6/); }

(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const errors = [], watch = p => { p.on("pageerror", e => errors.push(String(e))); p.on("console", m => m.type() === "error" && !/net::|Failed to load/.test(m.text()) && errors.push(m.text())); };
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"], reducedMotion: "reduce" }), p = await cx.newPage(); watch(p);
  const ready = JSON.stringify({ ready: true, lvl: 2 });
  const tools = (p, pre) => { let n = 0; const shot = async name => { await p.waitForTimeout(80); const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.getElementById("dlg").scrollWidth]); assert(w[0] <= w[1] && w[2] <= w[1], `sideways scroll on ${name}: ${w}`); if (out) await p.screenshot({ path: `${out}/${pre}${String(++n).padStart(2, "0")}-${name}.png` }); };
  const tap = (a, v) => p.click(`[data-a="${a}"]${v === undefined ? "" : `[data-v="${v}"]`} >> nth=0`), st = () => p.evaluate(() => JSON.parse(localStorage.getItem("hardop-v1"))); return { shot, tap, st }; };
  const section = async (pre, tab, fn) => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage(); watch(p); await p.goto(url); await p.evaluate(s => localStorage.setItem("hardop-v1", s), ready); await p.goto(url + "#" + tab); await p.reload(); await fn(p, tools(p, pre)); };
  const lessons = section("lesson-", "learn", async (p, { shot, tap, st }) => {
    const ids = await p.evaluate(() => LESSONS.map(l => l.id));
    /* answers the whole quiz: right, or wrong the first time */
    const quiz = async wrong => { const seen = []; for (let i = 0; i < 30 && await p.locator('[data-a="lans"]').count(); i++) { const it = await p.evaluate(() => [F.it.t, F.it.tries, F.it.old, F.w.order.length]); seen.push(it); await tap("lans", wrong && !it[1] && !it[2] ? 1 : 0); await tap("qnext"); } return seen; };
    for (const id of ids) {
      const hard = id.endsWith("1"); await p.evaluate(i => DO.lesson(i), id); await shot(`lesson-${id}`); for (let i = 0; i < 3; i++) { await tap("lnext"); if (i < 2) await shot(`lesson-${id}`); } await shot(`quiz-${id}`);
      if (id === "a1-1") { await p.reload(); assert.equal(await p.evaluate(() => S.lessons["a1-1"]), undefined); await p.evaluate(i => DO.lesson(i), id); for (let i = 0; i < 3; i++) await tap("lnext"); }
      const seen = (await quiz(hard)).filter(x => !x[2]).map(x => x[0] + x[1]); if (!hard) await shot("quiz-end");
      assert.deepEqual(seen, hard ? ["recall0", "true0", "apply0", "recall1", "true1", "apply1"] : ["recall0", "apply0", "hard0"], id); assert.equal((await st()).know[id].b, hard ? 0 : 1); await tap("close");
    }
    /* every question on a small screen, answered wrong, and long enough texts */
    await p.setViewportSize({ width: 320, height: 640 }); for (const id of ids) for (const t of ["recall", "true", "hard", "apply"]) { await p.evaluate(([i, t]) => { F = { queue: [ask(LESSONS.find(l => l.id === i), t)] }; quizNext(); quizAnswer(1); }, [id, t]); if (id < "a1-3") await shot(`wrong-${id}-${t}`); assert(await p.evaluate(() => dlg.scrollWidth <= innerWidth)); } await p.evaluate(() => closeAll()); await p.setViewportSize({ width: 390, height: 844 });
    /* the third try has one option less, coming back takes longer each time, a lesson from before the quiz is due */
    assert.deepEqual(await p.evaluate(() => { const l = LESSONS[0], it = { ...ask(l, "recall"), tries: 2 }; S.know = {}; const out = [question(it).order.length, dueLessons().length]; for (let i = 0; i < 6; i++) { learned(l, true); out.push(S.know[l.id].b); S.know[l.id].d = ymd(); } learned(l, false); out.push(S.know[l.id].b, S.know[l.id].d === shift(ymd(), 1)); S.know = {}; save(); render(); return out; }), [2, 24, 1, 2, 3, 4, 4, 4, 0, true]);
    assert.deepEqual(await p.evaluate(() => normalize({ know: { "a1-1": { b: 9, d: "2026-01-01" }, "a1-2": { b: 1, d: 5 }, "a1-3": null, zz: { b: 1, d: "2026-01-01" } } }).know), { "a1-1": { b: 4, d: "2026-01-01" } });
    await shot("learn-due"); await tap("review"); assert.equal((await quiz()).length, 5); await tap("close"); assert.equal(Object.keys((await st()).know).length, 5);
    assert.equal(Object.keys((await st()).lessons).length, 24);
  });
  const chats = [0, 1].map(half => section(`chat${half}-`, "practice", async (p, { shot, tap, st }) => {
    for (const id of (await p.evaluate(() => CHATS.map(c => c.id))).filter((_, i) => i % 2 === half)) for (const a of [0, 1, 2]) { await tap("chat", id); if (!a) await shot(`chat-${id}`); for (let t = 0; t < 3; t++) { await tap("csay", a); if (!a && t < 2) await shot(`chat-${id}`); await tap("cnext"); } if (!a) { await tap("cmodel"); assert(!(await p.isVisible("#ck0"))); await p.fill("#own", "Hi <there>"); await tap("cmodel"); await shot(`own-${id}`); } await tap("cdone"); await tap("close"); }
    assert.equal(Object.keys((await st()).chats).length, 4);
  }));
  const { shot, tap, st } = tools(p, "");
  await p.goto(url); await p.waitForTimeout(500);
  await shot("intro"); await p.keyboard.press("Escape"); assert(await p.isVisible("dialog"));
  await tap("istep"); await p.fill("#iname", `<b>Guy"`); await shot("name"); await tap("istep"); await shot("level"); await tap("ilvl", 2); await shot("care"); await tap("idone");
  assert.equal((await st()).lvl, 2); await shot("today");
  /* quest */
  const first = (await st()).today.id; await tap("swap", 0); assert.notEqual((await st()).today.id, first);
  await tap("begin"); await p.fill("#before", "8"); assert.equal(await p.textContent("#bnum"), "8"); await p.fill("#fear", "<img src=x onerror=alert(1)>"); await p.fill("#when", "At lunch"); await shot("guess"); await tap("run"); await shot("running");
  await p.reload(); await tap("finish"); await shot("how"); await tap("did", 1); await p.fill("#after", "3"); await tap("came", "no"); await p.fill("#note", "They said hi"); await shot("compare"); await tap("fsave"); await shot("yes"); await tap("close"); await shot("done");
  let s = await st(); assert.equal(s.log.length, 1); assert.equal(s.lvl, 2.5); assert.equal(s.today.done, true); assert.equal(Object.values(s.xp).reduce((a, c) => a + c), 25); assert.equal(await p.locator("main img, dialog img").count(), 0);
  await tap("more"); await tap("begin"); await tap("run"); await tap("finish"); await tap("did", 0); await tap("fsave"); await tap("close"); assert.equal((await st()).log.length, 2);
  /* mission */
  await p.click('nav a[href="#learn"]'); await p.waitForTimeout(100); await shot("learn");
  await tap("mission", "a1-m"); await tap("run"); assert(await p.isVisible("text=Mission in progress")); await tap("finish", "a1-m"); await tap("did", 1); await tap("fsave"); await tap("close"); assert.equal((await st()).log.length, 3);
  /* practice */
  await p.click('nav a[href="#practice"]'); await p.waitForTimeout(100); await shot("practice");
  /* talking */
  await tap("talk"); await shot("talk"); await tap("rec"); await p.waitForTimeout(6500); await shot("recording"); await tap("stop"); await p.waitForSelector("audio"); await shot("talked"); assert.equal((await st()).talks.length, 1); assert(await p.evaluate(() => mic === null));
  await tap("again"); await tap("rec"); await p.waitForTimeout(600); await tap("close"); assert(await p.evaluate(() => mic === null)); assert.equal((await st()).talks.length, 1);
  /* the game: goals, chest, monster, town, lock */
  await p.click('nav a[href="#today"]'); await p.waitForTimeout(100); await shot("game"); s = await st(); assert.deepEqual([s.acts.q, s.acts.t], [3, 1]);
  const day0 = await p.evaluate(() => ({ g: goalsFor(ymd(), acts()).every(x => x.done), n: S.notes, xp: totalXp() })); assert.equal(day0.n, day0.xp); assert.equal(await p.locator("[data-a=chest]").count(), day0.g ? 1 : 0);
  await p.evaluate(() => { acts().l = acts().c = 1; save(); render(); }); await tap("chest"); await shot("chest"); s = await st(); assert(s.notes >= day0.n + 26 && s.notes <= day0.n + 65 && s.chest === s.acts.d); await p.evaluate(() => DO.chest()); assert.equal((await st()).notes, s.notes);
  await tap("totown"); await p.waitForTimeout(150); await shot("town-empty"); await p.evaluate(() => { S.notes = 20; save(); render(); }); assert.equal(await p.locator(".buy:not(:disabled)").count(), 1); await tap("buy", "lamp"); await shot("bought"); await tap("close"); s = await st(); assert.deepEqual([s.notes, s.town], [0, ["lamp"]]);
  for (const n of [5, 12]) { await p.evaluate(n => { S.town = TOWN.map(b => b.id).slice(0, n); save(); render(); }, n); await shot("town-" + n); }
  await p.evaluate(() => { boss().dmg = BOSS_HP - 3; save(); DO.lesson("a1-1"); for (let i = 0; i < 3; i++) DO.lnext(); while (F.type === "quiz") { DO.lans(0); DO.qnext(); } }); await shot("monster-gone"); s = await st(); assert.deepEqual([s.notes, s.wins.length, s.boss.dmg], [70, 1, 120]); await tap("close"); await shot("town-wins");
  await p.click('nav a[href="#today"]'); await p.waitForTimeout(100); await tap("lock"); await shot("lock"); if (out) { await p.setViewportSize({ width: 390, height: 1900 }); await shot("lock-all"); await p.setViewportSize({ width: 390, height: 844 }); } await tap("lockon"); assert.equal(await p.getAttribute('a[href^="shortcuts:"]', "href"), `shortcuts://run-shortcut?name=Hardop%20done&input=text&text=${s.acts.d}`);
  if (out) await p.screenshot({ path: `${out}/today-full.png`, fullPage: true });
  await p.evaluate(() => { S.acts = null; S.boss = { w: "2020-01-06", dmg: 90 }; save(); render(); }); assert.equal(await p.locator('a[href^="shortcuts:"]').count(), 0); assert.equal(await p.evaluate(() => { const n = boss().dmg; save(); return n; }), 0);
  /* you, settings, backup */
  await p.click('nav a[href="#you"]'); await p.waitForTimeout(100); await shot("you"); if (out) await p.screenshot({ path: `${out}/you-full.png`, fullPage: true });
  assert.match(await p.textContent("main h1"), /<b>Guy"/);
  await tap("settings"); await shot("settings");
  const [ics] = await Promise.all([p.waitForEvent("download"), tap("ics")]); assert.match(fs.readFileSync(await ics.path(), "utf8"), /DTSTART:\d{8}T170000\r\n/);
  const [bak] = await Promise.all([p.waitForEvent("download"), tap("backup")]), before = await st(), file = await bak.path();
  await tap("wipe"); assert.equal((await st()).log.length, 3); await tap("wipe"); assert.equal((await st()).log.length, 0);
  await tap("istep"); await tap("istep"); await tap("ilvl", 1); await tap("idone"); await p.click('nav a[href="#you"]'); await tap("settings"); await p.setInputFiles("#restore", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("[1]") }); await p.waitForTimeout(200); assert.equal((await st()).log.length, 0);
  await p.setInputFiles("#restore", file); await p.waitForTimeout(300); assert.deepEqual(await st(), before);
  await tap("del"); await tap("del"); assert.equal((await st()).log.length, 2);
  /* rules */
  assert.deepEqual(await p.evaluate(() => [weekOf("2026-12-25"), weekOf("2026-12-21"), weekOf("2026-12-27"), bossOf("2026-12-28") - bossOf("2026-12-21"), normalize({ xp: { c: 41 } }).notes, normalize({ xp: { c: 41 }, notes: 3 }).notes, normalize({ town: ["lamp", "x", "lamp"] }).town.length]).then(a => [...a.slice(0, 3), (a[3] + 8) % 8, ...a.slice(4)]), ["2026-12-21", "2026-12-21", "2026-12-21", 1, 21, 3, 1]);
  assert(await p.evaluate(() => { let d = "2026-12-01"; for (let i = 0; i < 400; i++, d = shift(d, 1)) { const g = goalsFor(d, { q: 0, l: 0, c: 0, t: 0 }), n = chestSize(d, 5); if (g.length !== 3 || g.some(x => x.done) || n < 30 || n > 50) return false; } return true; }));
  const r = await p.evaluate(() => { const D = (...a) => Object.fromEntries(a.map(x => [shift("2027-03-31", -x), 1])), t = "2027-03-31", k = d => streak(d, t).n; return [k({}), k(D(0)), k(D(1, 2)), k(D(0, 2, 3)), k(D(0, 3)), k(D(0, 2, 4)), k(D(0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13)), k(D(2, 3)), shift("2028-02-28", 1), shift("2027-03-29", -1), level(0).n, level(50).n, level(124).n, level(125).n, JSON.stringify(normalize({ log: [{ d: "x" }], xp: { c: "9" }, today: 4, run: { zzz: 1 } }).log)]; });
  assert.deepEqual(r, [0, 1, 2, 3, 1, 2, 12, 2, "2028-02-29", "2027-03-28", 1, 2, 2, 3, "[]"]);
  assert(await p.evaluate(() => { for (let l = 1; l <= 5; l++) for (const d of [true, false]) { S.dating = d; for (let i = 0; i < 200; i++) { const q = pickQuest(l); if (!q || q.lvl !== l || (!d && q.k === "s")) return false; } } return true; }));
  /* Dutch: a phone set to Dutch starts in Dutch, nothing stays English, and every visitor has their own profile */
  const dutch = (async () => {
    const mk = async () => { const q = await (await b.newContext({ viewport: { width: 320, height: 700 }, locale: "nl-NL", permissions: ["microphone"], reducedMotion: "reduce" })).newPage(); watch(q); await q.goto(url); return q; };
    const q = await mk(), { shot, tap, st } = tools(q, "nl-");
    const ENGLISH = /\b(the|you|your|and|this|with|what|not|for|how|when|are|have|it's|don't|of the|days|times|notes|level)\b/i;
    const look = async name => { await shot(name); const t = await q.evaluate(() => { const r = dlg.open ? dlg : document.body; return [r.innerText, ...[...r.querySelectorAll("[aria-label],[placeholder]")].map(e => (e.getAttribute("aria-label") || "") + " " + (e.placeholder || ""))].join("\n"); }); const bad = t.split("\n").filter(l => ENGLISH.test(l)); assert.deepEqual(bad, [], "English on " + name); };
    assert.equal(await q.evaluate(() => document.documentElement.lang), "nl"); await look("intro");
    await tap("ui", "en"); assert(await q.isVisible("text=Get used to being heard")); await tap("ui", "nl"); assert(await q.isVisible("text=Wen eraan"));
    await tap("istep"); await q.fill("#iname", "Noor"); await look("name"); await tap("istep"); await look("level"); await tap("ilvl", 2); await look("care"); await tap("idone"); await look("today");
    /* every object with words has a Dutch version, and the language switch goes both ways */
    assert.deepEqual(await q.evaluate(() => { const has = new Set(TEXTS.map(t => t[0])); return [...QUESTS, ...MISSIONS, ...LESSONS, ...CHATS, ...COURSES, ...COURSES.flatMap(c => c.chapters), ...BOSSES, ...TOWN, ...SOURCES, ...Object.values(GOALS), ...Object.values(SKILLS)].filter(o => !has.has(o)).length; }), 0);
    assert.deepEqual(await q.evaluate(() => { const s = o => JSON.stringify(TEXTS.map(t => t[0])), nl = s(); setLang("en"); const en = s(); setLang("nl"); return [s() === nl, en === nl, LESSONS.every(l => l.cards.length === 3 && l.cards.every(c => c[0]) && l.opts.length === 3), CHATS.every(c => c.turns.length === 3 && c.turns.every(t => t[1].length === 3 && t[1].every(o => o.length === 4 && o.every(x => x !== undefined)))), Object.values(PROMPTS).map(a => a.length).join()]; }), [true, false, true, true, "8,8,8,8,6,6"]);
    assert.deepEqual(await q.evaluate(re => TEXTS.filter(t => new RegExp(re, "i").test(Object.values(t[2]).flat(9).filter(x => typeof x === "string" && x.includes(" ")).join(" "))).map(t => JSON.stringify(t[2]).slice(0, 80)), ENGLISH.source), []);
    await tap("begin"); await look("guess"); await q.fill("#fear", "Dat ze lachen"); await tap("run"); await look("running"); await tap("finish"); await look("how"); await tap("did", 1); await q.fill("#after", "3"); await tap("came", "no"); await look("compare"); await tap("fsave"); await look("won"); await tap("close"); await look("done");
    for (const t of ["learn", "practice", "town", "you"]) { await q.click(`nav a[href="#${t}"]`); await q.waitForTimeout(100); await look(t); }
    if (out) await q.screenshot({ path: `${out}/nl-you-full.png`, fullPage: true });
    await tap("settings"); await look("settings"); await tap("close"); await q.evaluate(() => DO.calm()); await look("calm"); await tap("close"); await q.evaluate(() => DO.lock()); await look("lock"); await tap("close");
    for (const id of await q.evaluate(() => LESSONS.map(l => l.id))) { await q.evaluate(i => DO.lesson(i), id); for (let i = 0; i < 3; i++) { if (out) await shot("les"); await tap("lnext"); } await look("quiz"); await tap("lans", 1); await look("answer"); await tap("close"); }
    assert.deepEqual(await q.evaluate(() => { const en = [], nl = []; for (const [l, a] of [["en", en], ["nl", nl]]) { setLang(l); for (const x of LESSONS) a.push(x.quiz.map(z => [Array.isArray(z[1]) ? z[1].length + new Set(z[1]).size : z[1], z[2]]).join()); } return [en.join() === nl.join(), LESSONS.every(x => x.quiz.length === 3 && x.quiz.every(z => x.cards[z[2]]))]; }), [true, true]);
    await q.evaluate(() => DO.chat(CHATS[0].id)); await look("chat"); for (let t = 0; t < 3; t++) { await tap("csay", 0); await tap("cnext"); } await q.fill("#own", "Nee"); await tap("cmodel"); await look("own"); await tap("cdone"); await tap("close");
    await q.evaluate(() => { S.town = TOWN.slice(0, 6).map(b => b.id); S.notes = 999; S.wins = [weekOf(ymd())]; acts().l = acts().c = acts().t = 1; S.lock = true; save(); render(); DO.chest(); }); await look("chest"); await tap("totown"); await q.waitForTimeout(150); await look("town-6"); await q.evaluate(() => DO.buy("clock")); await look("bought"); await tap("close"); await q.evaluate(() => { location.hash = "today"; }); await q.waitForTimeout(100); await look("today-all");
    await q.evaluate(() => DO.talk()); await look("talk"); await tap("rec"); await q.waitForTimeout(6000); await tap("stop"); await q.waitForSelector("audio"); await look("talked"); await tap("close");
    /* someone else with the same link */
    const mine = await st(), other = await mk(); assert(await other.isVisible("text=Wen eraan")); assert.equal(await other.evaluate(() => S.name + S.log.length + S.notes), "00"); assert(mine.log.length === 1 && mine.name === "Noor"); await other.evaluate(() => { S.name = "Iemand"; save(); }); await q.reload(); assert.deepEqual(await st(), mine);
    /* saves from before this version, and switching in the settings */
    assert.deepEqual(await q.evaluate(() => [normalize({ lang: "en" }), normalize({ lang: "en", words: true }), normalize({ ui: "en", lang: "nl" })].map(s => s.ui + s.lang)), ["nlnl", "nlen", "ennl"]);
    await q.evaluate(() => DO.settings()); await q.selectOption("#sui", "en"); await tap("ssave"); await q.reload(); assert.equal(await q.textContent("nav a"), "Today"); assert.equal((await st()).log.length, 1);
  })();
  await Promise.all([lessons, ...chats, dutch]);
  /* offline */
  await p.goto(url); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.waitForTimeout(500); srv.close(); srv.closeAllConnections(); await p.reload(); assert(await p.isVisible("nav a"), "offline");
  /* no microphone, dark, small and wide */
  const srv2 = http.createServer((q, r) => { const f = path.join(root, q.url.split("?")[0] === "/" ? "index.html" : q.url); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); }).listen(0), u2 = `http://localhost:${srv2.address().port}/`;
  const b2 = await chromium.launch();
  const size = async ([w, h, scheme]) => { const q = await (await b2.newContext({ viewport: { width: w, height: h }, colorScheme: scheme })).newPage(); watch(q); await q.goto(u2); await q.evaluate(s => { localStorage.setItem("hardop-v1", s); }, JSON.stringify(before)); for (const t of ["today", "learn", "practice", "town", "you"]) { await q.goto(u2 + "#" + t); await q.reload(); await q.waitForTimeout(150); assert(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} ${t}`); if (out) await q.screenshot({ path: `${out}/w${w}-${scheme}-${t}.png` }); }
    /* motion: on by default, paused behind an open screen, off when the phone asks for less */
    const moving = () => q.evaluate(() => document.getAnimations().filter(a => a.playState === "running" && document.querySelector("main").contains(a.effect.target)).length);
    await q.evaluate(() => { S.town = TOWN.map(b => b.id); save(); }); await q.goto(u2 + "#town"); await q.reload(); await q.waitForTimeout(1500); assert(await moving() > 60, "town stands still");
    if (w === 390) { const a = await q.locator(".town").screenshot({ path: out && out + "/move-1.png" }); await q.waitForTimeout(900); const c = await q.locator(".town").screenshot({ path: out && out + "/move-2.png" }); assert(!a.equals(c));
      const fps = await q.evaluate(() => new Promise(ok => { let n = 0; const t0 = performance.now(), f = t => { n++; t - t0 < 1500 ? requestAnimationFrame(f) : ok(n / 1.5); }; requestAnimationFrame(f); })); console.log("frames a second in the full town:", Math.round(fps));
      await q.goto(u2 + "#today"); await q.waitForTimeout(300); assert.equal(await q.evaluate(() => { const c = document.querySelector("main .chr"), b = c.querySelector(".bob"), n = b.getAnimations().length; c.dispatchEvent(new MouseEvent("click", { bubbles: true })); return b.getAnimations().length - n; }), 1);
      await q.waitForTimeout(1200); await q.click("[data-a=calm]"); assert.equal(await moving(), 0); await q.keyboard.press("Escape"); await q.emulateMedia({ reducedMotion: "reduce" }); assert.equal(await moving(), 0); await q.emulateMedia({ reducedMotion: "no-preference" }); }
    await q.goto(u2 + "#practice"); await q.click('[data-a=talk]'); await q.click('[data-a=rec]'); await q.waitForSelector("text=still practise with the timer"); await q.waitForTimeout(5300); await q.click('[data-a=stop]'); await q.waitForSelector("text=I can only time you"); };
  await Promise.all([[320, 640, "dark"], [1200, 800, "light"]].map(size)); await size([390, 844, "dark"]); // alone, because it measures smoothness
  await b.close(); await b2.close(); srv2.close(); assert.deepEqual(errors, []); console.log("All good");
})().catch(e => { console.error(e); process.exit(1); });
