// The Breakout desk: buys AND shorts breakouts on 4-hour candles.
// It lives outside engine.js on purpose, so adding it cannot change the other desks.
// Rules as shown in a public LuxAlgo demo (20-candle channel, rising ATR, sloping 200 EMA,
// 2 ATR stop, 1% risk). Nothing was tuned here. Deterministic, like engine.js.
import { COINS, HOUR, RULES, short } from './engine.js';

const H4 = 4 * HOUR;
export const BREAKOUT = { name: 'Breakout', idea: 'Buys when a price breaks out upwards, bets on a fall when it breaks down.' };
export const HISTORY = 400 * H4; // candles needed before the first decision
export const B = { channel: 20, atr: 14, ema: 200, stopAtr: 2, borrow: 0.0003 / 24 }; // shorts pay 0.03% a day

// What a position is worth now. A short sets its full value aside as collateral.
export const valueOf = (p, px) => (p.side === -1 ? 2 * p.qty * p.entry - p.qty * px - p.borrow : p.qty * px);

function dice(a, b) { let x = Math.imul((a ^ (b * 0x9e3779b1)) >>> 0, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }

export class Breakout {
  // luck: { p, seed } replaces the signal by dice, for the control group in the backtest.
  constructor({ coins = COINS, tradeFrom, luck = null }) {
    this.coins = coins; this.tradeFrom = tradeFrom; this.luck = luck;
    this.since = Math.floor((tradeFrom - HISTORY) / H4) * H4; // older candles are ignored, so the result never depends on how much was loaded
    this.S = Object.fromEntries(coins.map(c => [c, { bars: [], bar: null, day: [], vol: 0, last: 0, ema: 0, emaWas: 0, atr: 0, atrWas: 0, n: 0 }]));
    this.desk = { id: 'breakout', cash: RULES.startCash, pos: {}, orders: [], curve: [], cool: {}, trades: [], fees: 0, borrow: 0, peak: RULES.startCash, maxDD: 0, booked: 0, seen: 0 };
    this.journal = []; this.blocks = {}; this.ghosts = []; this.ghostDone = []; this.audit = { checks: 0, worst: 0 }; this.time = 0; this.id = 0; this.looks = 0;
  }
  log(coin, act, why, extra) { this.journal.push({ n: ++this.id, t: this.now, desk: 'breakout', coin, act, why, ...extra }); }
  equity() { const d = this.desk; let e = d.cash; for (const c in d.pos) e += valueOf(d.pos[c], this.S[c].last); return e; }

  step(time, K) {
    if (time < this.since) return;
    this.time = time; this.now = time + HOUR;
    this.fill(K); this.stops(K);
    for (const c of this.coins) if (K[c]) this.candle(this.S[c], K[c], time);
    const four = this.now % H4 === 0;
    if (four) for (const c of this.coins) this.closeBar(this.S[c]);
    if (four) this.ghosts = this.ghosts.filter(g => !(g.entry && this.turned(g) && this.ghostOut(g, this.S[g.coin].last)));
    if (this.now < this.tradeFrom) return;
    this.auditor();
    if (four) this.decide();
  }

  candle(s, [, o, h, l, c, v], time) {
    s.last = c; s.day.push([time, v]); s.vol += v; while (s.day[0][0] <= time - 24 * HOUR) s.vol -= s.day.shift()[1];
    if (!s.bar) s.bar = { h, l, c }; else { s.bar.h = Math.max(s.bar.h, h); s.bar.l = Math.min(s.bar.l, l); s.bar.c = c; }
  }
  closeBar(s) {
    s.fresh = !!s.bar; if (!s.bar) return;
    const b = s.bar, p = s.n ? s.bars.at(-1).c : b.c; s.bar = null; s.n++;
    // The channel of the 20 candles before this one.
    s.top = Math.max(...s.bars.map(x => x.h)); s.bottom = Math.min(...s.bars.map(x => x.l));
    s.emaWas = s.ema; s.ema = s.n === 1 ? b.c : s.ema + (b.c - s.ema) * 2 / (B.ema + 1);
    const tr = Math.max(b.h - b.l, Math.abs(b.h - p), Math.abs(b.l - p));
    s.atrWas = s.atr; s.atr += (tr - s.atr) / Math.min(s.n, B.atr);
    s.bars.push(b); if (s.bars.length > B.channel) s.bars.shift();
  }
  side(s) { return !s.fresh || s.n <= B.channel ? 0 : s.bars.at(-1).c > s.top ? 1 : s.bars.at(-1).c < s.bottom ? -1 : 0; }
  turned(p) { return this.side(this.S[p.coin]) === -p.side; }

  // ---------- Scanner ----------
  scan(coin) {
    const s = this.S[coin]; if (!s.fresh || s.n < B.ema) return null; this.looks++;
    if (this.luck) {
      const i = this.time / HOUR, c = this.coins.indexOf(coin) + 1 + this.luck.seed * 100;
      return dice(i, c) < this.luck.p ? { side: dice(i + 7919, c) < 0.5 ? 1 : -1, score: dice(i + 104729, c), why: 'Dice.' } : null;
    }
    const side = this.side(s);
    if (!side || s.atr <= s.atrWas || side * (s.ema - s.emaWas) <= 0) return null;
    const line = side > 0 ? s.top : s.bottom;
    return { side, score: Math.abs(s.last - line) / s.atr, why: `Closed ${side > 0 ? 'above' : 'below'} ${short(line)}, the ${side > 0 ? 'top' : 'bottom'} of the last 20 four-hour candles, with growing swings and a ${side > 0 ? 'rising' : 'falling'} long-term trend.` };
  }
  // ---------- Guard ----------
  // No price-spike rule here: a breakout is a price spike.
  guard(coin) {
    const d = this.desk, s = this.S[coin], back = d.curve[d.curve.length - 25];
    if (s.vol < RULES.minDayVolume) return ['thin market', `Only $${(s.vol / 1e6).toFixed(1)}M traded in 24 hours.`];
    if ((d.cool[coin] || 0) > this.now) return ['cooldown', `Stop-loss on ${coin} less than ${RULES.cooldown} hours ago.`];
    if (back && d.curve.at(-1)[1] / back[1] - 1 < RULES.dayLoss) return ['daily loss limit', 'This desk lost more than 3% in 24 hours.'];
    return null;
  }
  decide() {
    const d = this.desk, eq = this.equity(); let free = RULES.maxOpen;
    for (const c in d.pos) { if (this.turned(d.pos[c])) d.orders.push({ close: true, coin: c, why: `Broke out the other way, ${d.pos[c].side > 0 ? 'below' : 'above'} the last 20 candles.` }); else free--; }
    const wanted = [];
    for (const c of this.coins) { const leaving = d.orders.some(o => o.coin === c); if (d.pos[c] && !leaving) continue; const w = this.scan(c); if (w) wanted.push({ coin: c, ...w }); }
    wanted.sort((a, b) => b.score - a.score || (a.coin < b.coin ? -1 : 1));
    for (const w of wanted) {
      const s = this.S[w.coin], dist = B.stopAtr * s.atr, no = this.guard(w.coin);
      if (no) {
        if (this.ghosts.some(g => g.coin === w.coin)) continue;
        this.ghosts.push({ coin: w.coin, side: w.side, rule: no[0], t: this.now, dist }); (this.blocks[no[0]] ||= { n: 0, done: 0, right: 0, r: 0 }).n++;
        this.log(w.coin, 'BLOCKED', `${w.why} Guard said no (${no[0]}): ${no[1]}`, { rule: no[0], side: w.side }); continue;
      }
      if (free <= 0) continue; free--;
      // ---------- Sizer ----------
      const dollars = Math.min(eq * RULES.risk / (dist / s.last), eq * RULES.maxPos);
      d.orders.push({ coin: w.coin, side: w.side, dollars, dist, why: `${w.why} Size: $${Math.round(dollars).toLocaleString('en-US')}, ${dollars >= eq * RULES.maxPos * 0.999 ? 'the 25% maximum' : 'about 1% at risk'}.` });
    }
  }
  // ---------- Executor ----------
  fill(K) {
    const d = this.desk, wait = [];
    for (const o of d.orders) {
      const k = K[o.coin]; if (!k) { if (o.close) wait.push(o); continue; }
      if (o.close) { if (d.pos[o.coin]) this.close(o.coin, k[1], o.why, 'signal'); continue; }
      if (d.pos[o.coin]) continue;
      const px = k[1] * (1 + o.side * RULES.slip), dollars = Math.min(o.dollars, d.cash / (1 + RULES.fee)); if (dollars < RULES.startCash * 0.01) continue;
      const qty = dollars / px, fee = dollars * RULES.fee, stop = px - o.side * o.dist; d.cash -= dollars + fee; d.fees += fee;
      d.pos[o.coin] = { coin: o.coin, side: o.side, qty, entry: px, cost: dollars + fee, stop, firstStop: stop, target: null, borrow: 0, t: this.time, risk: qty * o.dist, why: o.why };
      this.log(o.coin, 'BUY', o.why, { price: px, dollars, stop, target: null, side: o.side });
    }
    d.orders = wait;
    for (const g of this.ghosts) if (!g.entry && K[g.coin]) { g.entry = K[g.coin][1] * (1 + g.side * RULES.slip); g.stop = g.entry - g.side * g.dist; g.t0 = this.time; }
  }
  close(coin, raw, why, kind) {
    const d = this.desk, p = d.pos[coin], px = raw * (1 - p.side * RULES.slip), fee = p.qty * px * RULES.fee, back = valueOf(p, px) - fee;
    d.cash += back; d.fees += fee; delete d.pos[coin]; const pnl = back - p.cost;
    if (kind === 'stop') d.cool[coin] = this.now + RULES.cooldown * HOUR;
    d.trades.push({ coin, side: p.side, t0: p.t, t1: this.now, entry: p.entry, exit: px, pnl, r: pnl / p.risk, kind });
    this.log(coin, 'SELL', why, { price: px, pnl, r: pnl / p.risk, side: p.side });
  }
  // Worst case: a price that jumps over the stop fills at the opening price.
  hit(p, k) { return p.side > 0 ? (k[3] <= p.stop ? Math.min(k[1], p.stop) : null) : (k[2] >= p.stop ? Math.max(k[1], p.stop) : null); }
  stops(K) {
    const d = this.desk;
    for (const c in d.pos) {
      const p = d.pos[c]; if (p.side < 0) { const b = p.qty * p.entry * B.borrow; p.borrow += b; d.borrow += b; }
      const out = K[c] ? this.hit(p, K[c]) : null; if (out !== null) this.close(c, out, 'Stop-loss hit.', 'stop');
    }
    this.ghosts = this.ghosts.filter(g => { const out = g.entry && K[g.coin] ? this.hit(g, K[g.coin]) : null; return out === null || !this.ghostOut(g, out); });
  }
  ghostOut(g, raw) {
    const px = raw * (1 - g.side * RULES.slip), hours = (this.now - g.t0) / HOUR;
    g.r = (g.side * (px - g.entry) - RULES.fee * (px + g.entry) - (g.side < 0 ? g.entry * B.borrow * hours : 0)) / g.dist;
    const b = this.blocks[g.rule]; b.done++; b.r += g.r; if (g.r <= 0) b.right++;
    this.ghostDone.push({ desk: 'breakout', coin: g.coin, rule: g.rule, t: g.t, t1: this.now, r: g.r }); return true;
  }
  // ---------- Auditor ----------
  auditor() {
    const d = this.desk, e = this.equity(); d.curve.push([this.now, e]); d.peak = Math.max(d.peak, e); d.maxDD = Math.min(d.maxDD, e / d.peak - 1);
    while (d.seen < d.trades.length) d.booked += d.trades[d.seen++].pnl;
    let own = RULES.startCash + d.booked; for (const c in d.pos) { const p = d.pos[c]; own += p.side * p.qty * (this.S[c].last - p.entry) - p.qty * p.entry * RULES.fee - p.borrow; }
    this.audit.checks++; this.audit.worst = Math.max(this.audit.worst, Math.abs(own - e));
  }
  stats() {
    const d = this.desk, T = d.trades, sum = a => a.reduce((s, t) => s + t.pnl, 0), w = T.filter(t => t.pnl > 0), l = T.filter(t => t.pnl <= 0), eq = this.equity();
    return { equity: eq, ret: eq / RULES.startCash - 1, maxDD: d.maxDD, trades: T.length, wins: w.length, winRate: T.length ? w.length / T.length : null, pf: l.length ? sum(w) / -sum(l) : null, avgR: T.length ? T.reduce((s, t) => s + t.r, 0) / T.length : null, fees: d.fees, open: Object.keys(d.pos).length };
  }
}
