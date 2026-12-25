/* De meldingen van Hardop: één klein geheugen met een eigen wekker. Bewaart per toestel alleen wat nodig is om op tijd één bericht te sturen. */
import { DurableObject } from "cloudflare:workers";
import { clean, encrypt, goodEndpoint, hello, localDay, message, nextAt, vapid } from "./lib.js";
const APP = "https://guyonvandenbos.github.io", MAX = 1000, FORGET = 60 * 864e5, LATE = 3 * 36e5, BATCH = 10;

export class HardopPush extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, time TEXT, tz TEXT, lang TEXT, done TEXT, next INTEGER, seen INTEGER, hello INTEGER)");
  }
  async wake() { const n = this.sql.exec("SELECT MIN(next) AS n FROM subs").one().n; if (n === null) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(Math.max(n, Date.now() + 1000)); }
  async put(b, greet) {
    const now = Date.now(), old = this.sql.exec("SELECT time, tz, next, hello FROM subs WHERE endpoint = ?", b.endpoint).toArray()[0];
    if (!old && this.sql.exec("SELECT COUNT(*) AS n FROM subs").one().n >= MAX) return 503;
    const next = old && old.time === b.time && old.tz === b.tz ? old.next : nextAt(b.time, b.tz, now), hi = greet && now - (old ? old.hello : 0) > 6e4;
    this.sql.exec("INSERT OR REPLACE INTO subs VALUES (?,?,?,?,?,?,?,?,?,?)", b.endpoint, b.p256dh, b.auth, b.time, b.tz, b.lang, b.done, next, now, hi ? now : old ? old.hello : 0);
    await this.wake();
    return hi ? this.send(b, hello(b.lang)) : 200;
  }
  async remove(endpoint) { this.sql.exec("DELETE FROM subs WHERE endpoint = ?", endpoint); await this.wake(); return 200; }
  async send(s, [title, body]) {
    try {
      const r = await fetch(s.endpoint, { method: "POST", body: await encrypt(JSON.stringify({ title, body }), s.p256dh, s.auth), headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "10800", urgency: "normal", authorization: await vapid(s.endpoint, JSON.parse(this.env.VAPID), APP + "/speeltuin/hardop/", Date.now()) } });
      if (r.status === 404 || r.status === 410) this.sql.exec("DELETE FROM subs WHERE endpoint = ?", s.endpoint); // meldingen zijn op het toestel uitgezet
      if (!r.ok) console.log("push", new URL(s.endpoint).hostname, r.status);
      return r.ok ? 200 : 502;
    } catch (e) { console.log("push", String(e)); return 502; }
  }
  async alarm() {
    const now = Date.now(); this.sql.exec("DELETE FROM subs WHERE seen < ?", now - FORGET);
    const due = this.sql.exec("SELECT * FROM subs WHERE next <= ? ORDER BY next LIMIT ?", now, BATCH).toArray();
    for (const s of due) this.sql.exec("UPDATE subs SET next = ? WHERE endpoint = ?", nextAt(s.time, s.tz, now), s.endpoint); // eerst doorschuiven, zodat niemand een bericht dubbel krijgt
    await this.wake();
    await Promise.all(due.map(s => { const day = localDay(now, s.tz); return s.done === day || now - s.next > LATE ? null : this.send(s, message(day, s.lang)); }));
  }
}
export default {
  async fetch(req, env) {
    const head = { "access-control-allow-origin": APP, "access-control-allow-methods": "PUT, DELETE", "access-control-allow-headers": "content-type", "access-control-max-age": "86400", vary: "origin" }, end = s => new Response(null, { status: s, headers: head });
    if (req.method === "OPTIONS") return end(204);
    if (new URL(req.url).pathname !== "/sub" || !["PUT", "DELETE"].includes(req.method)) return end(404);
    let b; try { const t = await req.text(); if (t.length > 3000) return end(413); b = JSON.parse(t); } catch { return end(400); }
    const store = env.STORE.get(env.STORE.idFromName("all"));
    if (req.method === "DELETE") return b && goodEndpoint(b.endpoint) ? end(await store.remove(b.endpoint)) : end(400);
    const c = clean(b); return c ? end(await store.put(c, b.hello === true)) : end(400);
  },
};
