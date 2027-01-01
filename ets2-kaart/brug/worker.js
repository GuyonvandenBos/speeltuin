// Doorgeefluik tussen de pc met het spel en de telefoon. Het ziet alleen versleutelde berichten en bewaart niets.
import { DurableObject } from 'cloudflare:workers';
import PAGINA from './pagina.js';
const MAX_BERICHT = 400000, MAX_TELEFOONS = 4;

// De worker kent alleen de SHA-256 van het token; het token zelf staat alleen op de pc.
const klopt = async (token, hash) => {
  if (!/^[0-9a-f]{64}$/.test(hash || '')) return false;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return crypto.subtle.timingSafeEqual(h, Uint8Array.from(hash.match(/../g), x => parseInt(x, 16)));
};
function pagina(vraag) {
  const p = Object.hasOwn(PAGINA, new URL(vraag.url).pathname) && PAGINA[new URL(vraag.url).pathname];
  if (!p || !['GET', 'HEAD'].includes(vraag.method)) return new Response('Bestaat niet.', { status: 404 });
  const headers = { 'content-type': p.type, etag: p.merk, 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' };
  if (vraag.headers.get('if-none-match')?.includes(p.merk)) return new Response(null, { status: 304, headers });
  return new Response(p.tekst ? p.inhoud : Uint8Array.from(atob(p.inhoud), c => c.charCodeAt(0)), { headers });
}
export default {
  async fetch(vraag, env) {
    const m = /^\/kamer\/([0-9a-f]{32})$/.exec(new URL(vraag.url).pathname);
    if (!m) return pagina(vraag);
    if (vraag.headers.get('upgrade') !== 'websocket') return new Response('Alleen voor de app.', { status: 426 });
    // De pc laat zien dat hij van jou is; een telefoon komt alleen binnen als de pc er al is.
    const [soort, token] = (vraag.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim());
    if (soort !== 'ets2' || (token && !await klopt(token, env.TOKEN_HASH))) return new Response('Geen toegang.', { status: 403 });
    return env.KAMER.getByName(m[1]).fetch(new Request('https://kamer/' + (token ? 'pc' : 'tel'), { headers: { upgrade: 'websocket' } }));
  },
};
export class Kamer extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(vraag) {
    const rol = new URL(vraag.url).pathname.slice(1), { 0: klant, 1: hier } = new WebSocketPair(), pc = this.ctx.getWebSockets('pc');
    const weg = (code, reden) => { hier.accept(); hier.close(code, reden); return new Response(null, { status: 101, webSocket: klant, headers: { 'sec-websocket-protocol': 'ets2' } }); };
    if (rol === 'pc') for (const w of pc) w.close(4000, 'Ergens anders gestart');
    else if (!pc.some(w => w.readyState === 1)) return weg(4001, 'De pc is er niet');
    else if (this.ctx.getWebSockets('tel').length >= MAX_TELEFOONS) return weg(4002, 'Te veel telefoons');
    this.ctx.acceptWebSocket(hier, [rol]); this.meld();
    return new Response(null, { status: 101, webSocket: klant, headers: { 'sec-websocket-protocol': 'ets2' } });
  }
  meld(behalve) {
    const open = r => this.ctx.getWebSockets(r).filter(w => w !== behalve && w.readyState === 1), t = JSON.stringify({ t: 'er', pc: open('pc').length > 0, tel: open('tel').length });
    for (const w of [...open('pc'), ...open('tel')]) w.send(t);
  }
  webSocketMessage(ws, b) {
    if (typeof b === 'string' || b.byteLength > MAX_BERICHT) return ws.close(1009, 'Onverwacht bericht');
    for (const w of this.ctx.getWebSockets(this.ctx.getTags(ws)[0] === 'pc' ? 'tel' : 'pc')) if (w.readyState === 1) w.send(b);
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} this.meld(ws); }
  webSocketError(ws) { this.meld(ws); }
}
