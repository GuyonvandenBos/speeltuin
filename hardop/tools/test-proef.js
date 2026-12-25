/* Belt met de fietsenmaker in een echte browser, met een ingesproken zin als microfoon. Groq wordt nagedaan.
   Gebruik: node tools/test-proef.js zin.wav [map voor schermafdrukken]. De opname moet eindigen met een paar seconden stilte. */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, ".."), out = process.argv[3], type = { ".html": "text/html", ".css": "text/css", ".png": "image/png" }, K = "gsk_" + "a".repeat(30);
(async () => {
  assert(process.argv[2], "geef een wav-bestand mee");
  const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split("?")[0]); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] || "text/plain" }); r.end(e ? "" : d); }); }).listen(0);
  const url = `http://localhost:${srv.address().port}/proef/`, errors = [], b = await chromium.launch({ channel: "chromium", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + path.resolve(process.argv[2])] });
  const open = async (o = {}) => {
    const cx = await b.newContext({ viewport: { width: 390, height: 800 }, ...o }), p = await cx.newPage(), calls = []; p.on("pageerror", e => errors.push(String(e)));
    await cx.route("https://api.groq.com/**", async r => {
      const q = r.request(), kind = q.url().includes("transcriptions") ? "oor" : "chat"; if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      assert.equal(q.headers().authorization, "Bearer " + K); calls.push({ kind, body: kind === "chat" ? q.postDataJSON() : q.postDataBuffer() }); const n = calls.filter(c => c.kind === kind).length, x = (o.reply || (() => null))(kind, n);
      if (x) return r.fulfill({ status: x, headers: { "access-control-allow-origin": "*" }, body: "{}" });
      await r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: kind === "oor" ? { text: n % 3 ? " Mijn band is <b>lek</b>." : " Dank je wel, doei!" } : { choices: [{ message: { content: ["Dat is **zeventien vijftig**.", "Donderdag kan. [einde]", "Doei! [einde]"][(n - 1) % 3] } }] } });
    });
    await p.goto(url); return { p, calls };
  };
  const shot = async (p, n) => { assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "te breed: " + n); if (out) await p.screenshot({ path: `${out}/proef-${n}.png`, fullPage: true }); };
  const withKey = async p => { await p.fill("#k", K); await p.click("form .btn"); await p.waitForSelector("#go"); };
  await Promise.all([
    (async () => { /* heel gesprek */
      const { p, calls } = await open(); await shot(p, "sleutel"); await p.fill("#k", "wachtwoord"); await p.click("form .btn"); assert.match(await p.textContent("[role=alert]"), /geen Groq-sleutel/); await withKey(p); await shot(p, "start");
      await p.click("#go"); await p.waitForSelector("#stop"); await shot(p, "gesprek"); await p.waitForSelector("#talk", { timeout: 70000 }); await shot(p, "klaar");
      assert.deepEqual(calls.map(c => c.kind), ["oor", "chat", "oor", "chat", "oor", "chat"]); assert.deepEqual(await p.locator("#talk p").allTextContents(), ["Fietsenmaker Van Dijk, met Karin.", "Mijn band is <b>lek</b>.", "Dat is zeventien vijftig.", "Mijn band is <b>lek</b>.", "Donderdag kan.", "Dank je wel, doei!", "Doei!"]);
      assert.equal(calls[3].body.messages.length, 5); assert.equal(calls[5].body.messages.length, 7); assert(await p.evaluate(() => C.mic.getTracks().every(t => t.readyState === "ended")), "microfoon blijft aan"); assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), ["hardop-proef-key"]);
      await p.click("#again"); await p.click("#del"); assert.equal(await p.evaluate(() => localStorage.length), 0); assert.equal(await p.locator("#k").count(), 1);
    })(),
    (async () => { const { p } = await open({ viewport: { width: 320, height: 640 }, colorScheme: "dark", reply: () => 401 }); await shot(p, "smal"); await withKey(p); await shot(p, "smal2"); await p.click("#go"); await p.waitForSelector("#k", { timeout: 40000 }); assert.match(await p.textContent("[role=alert]"), /accepteert deze sleutel niet/); assert.equal(await p.evaluate(() => localStorage.length), 0); })(),
    (async () => { /* tegoed van het eerste model op: het tweede neemt over */ const { p, calls } = await open({ reply: (k, n) => k === "chat" && n === 1 ? 429 : null }); await withKey(p); await p.click("#go"); await p.waitForFunction(() => C.log.length > 2, null, { timeout: 40000 }); assert.deepEqual(calls.filter(c => c.kind === "chat").slice(0, 2).map(c => c.body.model), ["qwen/qwen3.8-27b", "openai/gpt-oss-120b"]); })(),
    (async () => { const { p } = await open(); await withKey(p); await p.click("#go"); await p.click("#stop"); assert.equal(await p.textContent("h1"), "Opgehangen"); await p.waitForTimeout(6000); assert.equal(await p.textContent("h1"), "Opgehangen"); })(),
  ]);
  await b.close(); srv.close(); assert.deepEqual(errors, []); console.log("Alles goed");
})().catch(e => { console.error(e); process.exit(1); });
