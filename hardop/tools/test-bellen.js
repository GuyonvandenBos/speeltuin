/* Loopt de belroute door in een echte browser. Gebruik: node tools/test-bellen.js [map voor schermafdrukken] */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, ".."), out = process.argv[2], type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split("?")[0]); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); }).listen(0);
  const url = `http://localhost:${srv.address().port}/bellen/`, b = await chromium.launch(), errors = [];
  const run = async (width, scheme) => {
    const cx = await b.newContext({ viewport: { width, height: 780 }, colorScheme: scheme, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] }), p = await cx.newPage(); let n = 0;
    p.on("pageerror", e => errors.push(String(e))); p.on("console", m => m.type() === "error" && !/net::|Failed to load/.test(m.text()) && errors.push(m.text()));
    const shot = async name => { assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "te breed: " + name); if (out) await p.screenshot({ path: `${out}/bel${width}-${++n}-${name}.png`, fullPage: true }); };
    const tap = a => p.click(`[data-a="${a}"]`), pick = (k, v) => p.click(`[data-k="${k}"][data-v="${v}"]`), h1 = () => p.textContent("h1"), st = () => p.evaluate(() => S);
    await p.goto(url); await p.waitForTimeout(300);
    /* opent bij stap 1, zonder account en zonder de rest van de app */
    assert.equal(await h1(), "Bel een bandje of een vriend"); assert.equal(await p.locator("nav, input, main a").count(), 0); assert(await p.isDisabled('[data-a="go"]')); await shot("start");
    await tap("small"); assert.equal(await h1(), "Zeg je zin zonder te bellen"); await shot("kleiner"); await pick("before", 4); await tap("go"); await tap("did"); await pick("after", 2); await tap("compare"); assert.equal(await h1(), "Het viel mee"); await tap("next");
    assert.equal(await h1(), "Bel een bandje of een vriend");
    await pick("before", 6); await p.keyboard.press("ArrowRight"); assert.equal((await st()).before, 7); await tap("go"); await shot("bezig"); await p.reload(); await tap("did"); await shot("na"); await pick("after", 7); await tap("compare"); await shot("klaar"); await tap("next");
    await pick("before", 8); await tap("go"); await tap("didnt"); assert.match(await h1(), /ook informatie/); await shot("niet"); await tap("small"); assert.equal(await h1(), "Speel het gesprek eerst na"); await tap("big");
    for (const s of [2, 3, 4]) { assert.match(await p.textContent(".tag"), new RegExp(`Stap ${s} van 4`)); assert(await p.locator(".say .msg").count()); if (s > 2) { await tap("small"); assert(await p.locator(".say .msg").count()); await tap("big"); } await pick("before", 5); await tap("go"); await tap("did"); await pick("after", 6); await tap("compare"); assert.match(await h1(), /lastiger/); await tap("next"); }
    await shot("einde"); assert.equal((await st()).log.length, 6); assert.equal(await p.locator("tbody tr").count(), 6);
    await p.evaluate(() => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); }); await tap("share"); await p.waitForTimeout(100);
    const text = await p.evaluate(() => navigator.clipboard.readText()); assert.match(text, /Stap 1 \(kleiner\), Zeg je zin zonder te bellen: vooraf 4, achteraf 2\n/); assert.match(text, /Stap 2, .*vooraf 8, niet gedaan\n/); assert.match(text, /Alle vier/); if (width === 390) console.log(text);
    /* kapotte opslag, eigen opslag naast de app, wissen */
    assert.deepEqual(await p.evaluate(() => [null, 5, { step: 9, log: [{ s: 7 }, { s: 1, b: 3, a: "x" }], phase: "klaar" }, { step: 2, phase: "na" }].map(x => { const s = normalize(x); return s.step + s.phase + s.log.length; })), ["0voor0", "0voor0", "0voor0", "2voor0"]);
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), ["hardop-bellen-v1"]);
    await tap("wipe"); assert.equal((await st()).log.length, 6); await tap("wipe"); assert.equal((await st()).log.length, 0); assert.equal(await h1(), "Bel een bandje of een vriend");
    await cx.close();
  };
  await Promise.all([run(320, "dark"), run(390, "light"), run(1200, "light")]);
  await b.close(); srv.close(); assert.deepEqual(errors, []); console.log("Alles goed");
})().catch(e => { console.error(e); process.exit(1); });
