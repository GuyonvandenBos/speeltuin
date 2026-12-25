/* Test de meldingen: rekenwerk, versleuteling en het app-deel. De echte server wordt nagedaan. Gebruik: node tools/test-push.js [map] */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert"), { pathToFileURL } = require("url"), os = require("os");
const root = path.join(__dirname, ".."), out = process.argv[2], type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
(async () => {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hardop-")), "lib.mjs"); fs.copyFileSync(path.join(root, "server/lib.js"), tmp); const L = await import(pathToFileURL(tmp));
  /* tijd, ook rond de zomertijd */
  const at = (t, z, f) => new Date(L.nextAt(t, z, Date.parse(f))).toISOString().slice(0, 16);
  assert.equal(at("17:00", "Europe/Amsterdam", "2026-12-25T15:00Z"), "2026-12-25T16:00"); assert.equal(at("17:00", "Europe/Amsterdam", "2026-12-25T16:00Z"), "2026-12-26T16:00"); assert.equal(at("17:00", "Europe/Amsterdam", "2027-03-27T17:00Z"), "2027-03-28T15:00"); assert.equal(at("17:00", "Europe/Amsterdam", "2027-10-30T16:00Z"), "2027-10-31T16:00");
  assert.equal(at("00:05", "Europe/Amsterdam", "2026-12-25T22:59Z"), "2026-12-25T23:05"); assert.equal(at("08:00", "Asia/Tokyo", "2026-12-25T22:00Z"), "2026-12-25T23:00"); assert.equal(at("02:30", "Europe/Amsterdam", "2027-03-27T12:00Z").slice(0, 10), "2027-03-28"); assert.equal(L.localDay(Date.parse("2026-12-25T23:30Z"), "Europe/Amsterdam"), "2026-12-26");
  /* invoer: alleen echte meldingsdiensten */
  const ok = { endpoint: "https://web.push.apple.com/abc", p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg", time: "17:00", tz: "Europe/Amsterdam", lang: "nl", name: "Noor" };
  assert.deepEqual(Object.keys(L.clean(ok)).sort(), ["auth", "done", "endpoint", "lang", "p256dh", "time", "tz"]);
  for (const bad of [{ endpoint: "https://evil.example/x" }, { endpoint: "http://web.push.apple.com/x" }, { endpoint: "https://web.push.apple.com.evil.example/x" }, { endpoint: "https://a@web.push.apple.com/x" }, { time: "25:00" }, { tz: "Mars/Base" }, { p256dh: "AAAA" }, { auth: 5 }]) assert.equal(L.clean({ ...ok, ...bad }), null, JSON.stringify(bad));
  /* versleuteling: het voorbeeld uit RFC 8291 */
  const pub = L.un64("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"), E = { name: "ECDH", namedCurve: "P-256" }, xy = { x: L.b64(pub.slice(1, 33)), y: L.b64(pub.slice(33)) };
  const pair = { publicKey: await crypto.subtle.importKey("raw", pub, E, true, []), privateKey: await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", ...xy, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, E, false, ["deriveBits"]) };
  assert.equal(L.b64(await L.encrypt("When I grow up, I want to be a watermelon", ok.p256dh, ok.auth, { pair, salt: L.un64("DGv6ra1nlYgDCS1FRnbzlw") })), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  const days = Array.from({ length: 70 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10)); for (const l of ["nl", "en"]) for (const d of days) assert(L.message(d, l).every(x => x && x.length < 110));

  const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split("?")[0]); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ channel: "chromium" }), errors = [];
  const open = async (o = {}, init) => { const cx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "nl-NL", reducedMotion: "reduce", permissions: ["notifications"], ...o }), p = await cx.newPage(), calls = []; p.on("pageerror", e => errors.push(String(e)));
    await cx.route("https://hardop-push.*/**", async r => { calls.push([r.request().method(), r.request().postDataJSON()]); await r.fulfill({ status: calls.fail ? 500 : 200, headers: { "access-control-allow-origin": "*" } }); });
    await cx.addInitScript(() => { let sub = localStorage.getItem("t-sub"); const make = () => ({ endpoint: "https://web.push.apple.com/abc", toJSON: () => ({ endpoint: "https://web.push.apple.com/abc", keys: { p256dh: "P", auth: "A" } }), unsubscribe: async () => { sub = null; localStorage.removeItem("t-sub"); return true; } }); PushManager.prototype.getSubscription = async () => sub ? make() : null; PushManager.prototype.subscribe = async o => { if (o.applicationServerKey.length !== 65 || !o.userVisibleOnly) throw 1; sub = "1"; localStorage.setItem("t-sub", "1"); return make(); }; Notification.requestPermission = async () => window.answer || "granted"; Object.defineProperty(Notification, "permission", { get: () => window.answer || "granted" }); });
    if (init) await cx.addInitScript(init); await p.goto(url); await p.evaluate(() => { S.ready = true; S.name = "Noor"; save(); }); await p.reload(); await p.waitForTimeout(300); return { p, calls, cx }; };
  const tap = (p, a) => p.click(`[data-a="${a}"]`), text = p => p.textContent("#pushbox");
  const { p, calls, cx } = await open(); assert.equal(calls.length, 0, "stuurt iets zonder toestemming");
  assert.deepEqual(await p.evaluate(ms => ms.map(([d, m]) => bossOf(weekOf(d)) === m), days.map(d => [d, L.monsterOf(Date.parse(d) / 864e5)])).then(a => a.every(Boolean)), true); // zelfde monster als in de app
  assert.deepEqual(await p.evaluate(() => BOSSES.map(x => x[0])), L.MONSTERS.nl);
  await p.evaluate(() => DO.settings()); assert.match(await text(p), /Eén bericht op dagen/); await p.locator("#pushbox").scrollIntoViewIfNeeded(); if (out) await p.screenshot({ path: out + "/push-uit.png" });
  calls.fail = true; await tap(p, "pushon"); await p.waitForSelector("text=Dat lukte niet"); assert.equal(await p.evaluate(() => `${pushTime()}${localStorage.getItem("t-sub")}`), "nullnull"); calls.fail = false; calls.length = 0;
  await p.fill("#ptime", "18:30"); await tap(p, "pushon"); await p.waitForSelector("text=Ze staan aan"); if (out) await p.screenshot({ path: out + "/push-aan.png" });
  assert.equal(calls.length, 1); assert.deepEqual(Object.keys(calls[0][1]).sort(), ["auth", "done", "endpoint", "hello", "lang", "p256dh", "time", "tz"]); assert.deepEqual([calls[0][0], calls[0][1].time, calls[0][1].hello, calls[0][1].done, calls[0][1].lang], ["PUT", "18:30", true, "", "nl"]); assert(!JSON.stringify(calls).includes("Noor"));
  await p.evaluate(() => { closeAll(); reward("c", 5, "l"); }); await p.waitForTimeout(200); assert.equal(calls[1][1].done, await p.evaluate(() => ymd())); assert(!calls[1][1].hello);
  await p.reload(); await p.waitForTimeout(400); assert.equal(calls.length, 3); assert(!(await p.evaluate(() => JSON.stringify(S))).includes("18:30"));
  /* het bericht zelf (de kale headless browser kan geen meldingen tonen, vandaar channel hierboven) */
  const cdp = await cx.newCDPSession(p); let reg; cdp.on("ServiceWorker.workerRegistrationUpdated", e => { for (const r of e.registrations) reg = r.registrationId; }); await cdp.send("ServiceWorker.enable"); await p.waitForTimeout(300);
  for (const [data, want] of [[JSON.stringify({ title: "Bolt staat klaar", body: "Bibberen mag." }), "Bolt staat klaar|Bibberen mag."], ["kapot", "Hardop|"]]) { await cdp.send("ServiceWorker.deliverPushMessage", { origin: url.slice(0, -1), registrationId: reg, data }); await p.waitForTimeout(400); assert.deepEqual(await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.title + "|" + n.body)), [want]); }
  await p.evaluate(() => DO.settings()); await tap(p, "pushoff"); await p.waitForSelector("text=Eén bericht op dagen"); assert.equal(calls.at(-1)[0], "DELETE"); const n = calls.length; await p.reload(); await p.waitForTimeout(300); assert.equal(calls.length, n);
  /* geweigerd, geen ondersteuning, iPhone buiten het beginscherm */
  const no = await open({}, () => { window.answer = "denied"; }); await no.p.evaluate(() => DO.settings()); assert.match(await text(no.p), /geblokkeerd/);
  const old = await open({}, () => { delete window.PushManager; }).catch(() => null); if (old) { await old.p.evaluate(() => DO.settings()); assert.match(await text(old.p), /geen berichten ontvangen/); }
  const ip = await open({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }); await ip.p.evaluate(() => DO.settings()); assert.match(await text(ip.p), /beginscherm/);
  await b.close(); srv.close(); assert.deepEqual(errors, []); console.log("Alles goed");
})().catch(e => { console.error(e); process.exit(1); });
