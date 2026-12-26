// The trading floor: a deterministic paper-trading engine.
// Same candles in, same trades out. The web app and the backtest both run this file.
//
// Every closed hourly candle goes through six agents:
//   Scanner -> Guard -> Sizer -> Executor -> Logger -> Auditor
// Decisions use closed candles only and are filled at the NEXT candle's open.

export const HOUR = 36e5;
export const COINS = ['BTC', 'ETH', 'BNB', 'XRP', 'SOL', 'ADA', 'DOGE', 'TRX', 'LINK', 'AVAX', 'LTC', 'DOT', 'UNI', 'ATOM', 'ETC'];
export const WARMUP = 24 * 31; // hours of history needed before the first decision

export const RULES = {
  startCash: 10000,
  fee: 0.001, // 0.10% per side, the normal spot rate on a large exchange
  slip: 0.0005, // 0.05% per side
  risk: 0.01, // lose about 1% of the desk when a stop is hit
  maxPos: 0.25, // at most 25% of the desk in one coin
  maxOpen: 4,
  stopAtr: 1.5, // in daily ATRs
  // Guard
  minDayVolume: 5e6, // dollars traded in the last 24 hours
  spikeAtr: 4, // last hour's range against its own average
  btcDrop: -0.04, // no new buys when BTC fell this much in 24 hours
  dayLoss: -0.03, // a desk that lost 3% in 24 hours stops buying
  cooldown: 24, // hours away from a coin after a stop-loss
};

export const DESKS = {
  trend: { name: 'Trend', idea: 'Buys new 30-day highs and follows them with a trailing stop.', maxHold: 24 * 21, trail: 3, look: 720 },
  leaders: { name: 'Leaders', idea: 'Every Monday it moves into the strongest coins of the past month.', maxHold: 24 * 90, look: 720, top: 3, keep: 6 },
  memory: { name: 'Memory', idea: 'Buys when similar situations went up in the past, and keeps learning.', maxHold: 24 * 5, target: 3, edge: 0.012 },
  monkey: { name: 'Monkey', idea: 'Buys at random. A desk that cannot beat the monkey has no skill.', maxHold: 24 * 5, target: 3 },
};
export const DESK_IDS = Object.keys(DESKS);
const COST = 2 * (RULES.fee + RULES.slip);
export const HORIZON = 48; // hours ahead that the Memory desk learns about

// ---------- indicators, one candle at a time ----------
class Series {
  constructor() { this.c = []; this.h = []; this.l = []; this.v = []; this.s50 = 0; this.s200 = 0; this.vol24 = 0; this.atr = 0; this.dayAtr = 0; this.gain = 0; this.loss = 0; this.n = 0; }
  push([, , h, l, c, v]) {
    const p = this.n ? this.c[this.n - 1] : c;
    this.c.push(c); this.h.push(h); this.l.push(l); this.v.push(v); const n = ++this.n;
    this.s50 += c - (n > 50 ? this.c[n - 51] : 0);
    this.s200 += c - (n > 200 ? this.c[n - 201] : 0);
    this.vol24 += v - (n > 24 ? this.v[n - 25] : 0);
    const tr = Math.max(h - l, Math.abs(h - p), Math.abs(l - p));
    this.range = tr; this.prevAtr = this.atr || tr;
    this.atr += (tr - this.atr) / Math.min(n, 48);
    const g = Math.max(0, c - p), d = Math.max(0, p - c), k = Math.min(n, 14);
    this.gain += (g - this.gain) / k; this.loss += (d - this.loss) / k;
    if (n >= 24) { // true range of the last 24 hours, smoothed over about 10 days
      let H = -Infinity, L = Infinity; for (let i = n - 24; i < n; i++) { if (this.h[i] > H) H = this.h[i]; if (this.l[i] < L) L = this.l[i]; }
      this.dayAtr = this.dayAtr ? this.dayAtr + ((H - L) - this.dayAtr) / 240 : H - L;
    }
  }
  get close() { return this.c[this.n - 1]; }
  get sma50() { return this.s50 / Math.min(this.n, 50); }
  get sma200() { return this.s200 / Math.min(this.n, 200); }
  get rsi() { return this.loss ? 100 - 100 / (1 + this.gain / this.loss) : 100; }
  ret(k) { return this.n > k ? this.close / this.c[this.n - 1 - k] - 1 : 0; }
  highBefore(k) { let m = -Infinity; for (let i = Math.max(0, this.n - 1 - k); i < this.n - 1; i++) if (this.h[i] > m) m = this.h[i]; return m; }
}

const level = (x, a, b) => (x < a ? 0 : x < b ? 1 : 2);
export function situation(s, btc) {
  const d = s.dayAtr / s.close;
  return [
    s.close > s.sma200 ? (s.sma50 > s.sma200 ? 2 : 1) : 0,
    level(s.rsi, 35, 65),
    level(s.ret(72) / d, -1, 1),
    level(s.atr * 5 / s.dayAtr, 0.9, 1.2),
    btc.close > btc.sma200 ? (btc.ret(168) > 0 ? 2 : 1) : 0,
  ];
}
const SITUATION_WORDS = [
  ['in a downtrend', 'recovering', 'in an uptrend'], ['oversold', 'normal RSI', 'overbought'],
  ['weak 3 days', 'flat 3 days', 'strong 3 days'], ['quiet', 'normal swings', 'wild swings'], ['BTC weak', 'BTC mixed', 'BTC strong']];
export const describe = lv => lv.map((x, i) => SITUATION_WORDS[i][x]).join(', ');
const memKeys = lv => ['all', 'C' + lv[0] + lv[1] + lv[4], 'F' + lv.join('')];

// Small random generator, seeded by hour and coin, so the monkey can be replayed exactly.
function dice(a, b) { let x = Math.imul((a ^ (b * 0x9e3779b1)) >>> 0, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }

export class Floor {
  // tradeFrom: first hour (ms) in which decisions are allowed. memory: learned table to start from.
  constructor({ coins = COINS, tradeFrom = 0, memory = null, rules = {}, guard = true, seed = 7, only = DESK_IDS } = {}) {
    this.R = { ...RULES, ...rules }; this.coins = coins; this.tradeFrom = tradeFrom; this.guardOn = guard; this.seed = seed; this.run = only;
    this.S = Object.fromEntries(coins.map(c => [c, new Series()]));
    this.mem = new Map(Object.entries(memory || {}).map(([k, v]) => [k, [...v]]));
    this.lessons = []; this.lessonHead = 0;
    this.desks = Object.fromEntries(DESK_IDS.map(id => [id, { id, cash: this.R.startCash, pos: {}, orders: [], curve: [], cool: {}, trades: [], fees: 0, peak: this.R.startCash, maxDD: 0 }]));
    this.journal = []; this.ghosts = []; this.ghostDone = []; this.blocks = {}; this.id = 0;
    this.bench = null; this.time = 0; this.hours = 0; this.started = null; this.audit = { checks: 0, worst: 0 };
    this.last = {};
  }

  log(desk, coin, act, why, extra) { this.journal.push({ n: ++this.id, t: this.now, desk, coin, act, why, ...extra }); }

  equity(d) { let e = d.cash; for (const c in d.pos) e += d.pos[c].qty * this.S[c].close; return e; }

  // candles: { BTC: [time, open, high, low, close, dollarVolume], ... } that closed together
  step(time, candles) {
    this.time = time; this.now = time + HOUR; this.hours++; this.last = candles;
    for (const id of this.run) { this.fill(this.desks[id], candles); this.exits(this.desks[id], candles); }
    this.followGhosts(candles);
    for (const c of this.coins) if (candles[c]) this.S[c].push(candles[c]);
    if (!this.run.length || this.run.includes('memory')) this.learn(candles);
    if (this.now < this.tradeFrom || this.S.BTC.n < WARMUP) return;
    if (!this.started) this.open(time);
    for (const id of this.run) this.auditor(this.desks[id]);
    this.bench.curve.push([this.now, this.R.startCash * this.S.BTC.close / this.bench.btc, this.R.startCash * mean(Object.entries(this.bench.all).map(([c, p]) => this.S[c].close / p))]);
    for (const id of this.run) this.decide(this.desks[id], candles);
  }

  open() {
    this.started = this.now;
    this.bench = { btc: this.S.BTC.close * (1 + COST / 2), all: Object.fromEntries(this.coins.filter(c => this.S[c].n >= WARMUP).map(c => [c, this.S[c].close * (1 + COST / 2)])), curve: [] };
  }

  // ---------- Executor ----------
  fill(d, K) {
    for (const o of d.orders) {
      const k = K[o.coin]; if (!k) { if (o.side === 'sell') (d.keep ||= []).push(o); continue; }
      if (o.side === 'sell') { if (d.pos[o.coin]) this.close(d, o.coin, k[1], o.why, 'signal'); continue; }
      const px = k[1] * (1 + this.R.slip); const qty = Math.min(o.dollars, d.cash / (1 + this.R.fee)) / px;
      if (!(qty > 0)) continue;
      const fee = qty * px * this.R.fee; d.cash -= qty * px + fee; d.fees += fee;
      const stop = px - o.stopDist;
      d.pos[o.coin] = { coin: o.coin, qty, entry: px, cost: qty * px + fee, stop, firstStop: stop, target: o.targetDist ? px + o.targetDist : null, trail: o.trail, high: px, t: this.time, why: o.why, risk: qty * o.stopDist };
      this.log(d.id, o.coin, 'BUY', o.why, { price: px, dollars: qty * px, stop, target: d.pos[o.coin].target });
    }
    d.orders = d.keep || []; d.keep = null;
  }
  close(d, coin, raw, why, kind) {
    const p = d.pos[coin], px = raw * (1 - this.R.slip), gross = p.qty * px, fee = gross * this.R.fee;
    d.cash += gross - fee; d.fees += fee; delete d.pos[coin];
    const pnl = gross - fee - p.cost;
    if (kind === 'stop' && pnl < 0) d.cool[coin] = this.now + this.R.cooldown * HOUR;
    d.trades.push({ coin, t0: p.t, t1: this.now, entry: p.entry, exit: px, pnl, r: pnl / p.risk, kind });
    this.log(d.id, coin, 'SELL', why, { price: px, pnl, r: pnl / p.risk });
  }
  exits(d, K) {
    for (const coin in d.pos) {
      const p = d.pos[coin], k = K[coin]; if (!k) continue;
      // Worst case first: when stop and target are both inside one candle, count the stop.
      if (k[3] <= p.stop) { this.close(d, coin, Math.min(k[1], p.stop), p.stop > p.entry ? 'Trailing stop hit, profit kept.' : p.stop > p.firstStop ? 'Trailing stop hit.' : 'Stop-loss hit.', 'stop'); continue; }
      if (p.target && k[2] >= p.target) { this.close(d, coin, Math.max(k[1], p.target), 'Target reached.', 'target'); continue; }
      if (k[2] > p.high) p.high = k[2];
      if (p.trail) p.stop = Math.max(p.stop, p.high - p.trail);
    }
  }

  // ---------- Scanner ----------
  scan(id, coin) {
    const s = this.S[coin], btc = this.S.BTC;
    if (id === 'trend') {
      if (btc.close < btc.sma200 || s.close < s.sma200) return null;
      const top = s.highBefore(DESKS.trend.look);
      return s.close > top ? { score: s.ret(DESKS.trend.look) / (s.dayAtr / s.close), why: `New 30-day high, above ${short(top)}.` } : null;
    }
    if (id === 'leaders') {
      if (!this.monday() || btc.close < btc.sma200) return null;
      const place = this.ranking().indexOf(coin) + 1;
      if (!place || place > DESKS.leaders.top || s.ret(DESKS.leaders.look) <= 0) return null;
      return { score: -place, why: `Number ${place} of ${this.coins.length} this month: ${pct(s.ret(DESKS.leaders.look), 0)} in 30 days.` };
    }
    if (id === 'memory') {
      const lv = situation(s, btc), e = this.recall(lv);
      if (e.n < 200 || e.mean < COST + DESKS.memory.edge || e.win < 0.5) return null;
      return { score: e.mean / (s.dayAtr / s.close), why: `${e.n.toLocaleString('en-US')} similar hours (${describe(lv)}) gave ${pct(e.mean)} on average in 2 days, up ${(e.win * 100).toFixed(0)}% of the time.` };
    }
    const x = dice(this.time / HOUR, this.coins.indexOf(coin) + 1 + this.seed * 100);
    return x < 0.0035 ? { score: x, why: 'The dice said so.' } : null;
  }
  monday() { return new Date(this.now).getUTCDay() === 1 && new Date(this.now).getUTCHours() === 0; }
  // Coins from strongest to weakest month, measured in each coin's own daily swings.
  ranking() {
    const k = DESKS.leaders.look, power = c => this.S[c].ret(k) / (this.S[c].dayAtr / this.S[c].close);
    return this.coins.filter(c => this.S[c].n >= WARMUP).sort((a, b) => power(b) - power(a) || (a < b ? -1 : 1));
  }
  recall(lv) {
    const K = 300; let mean = 0, win = 0.5, n = 0;
    for (const k of memKeys(lv)) { const m = this.mem.get(k) || [0, 0, 0]; mean = (m[1] + K * mean) / (m[0] + K); win = (m[2] + K * win) / (m[0] + K); n = m[0]; }
    return { mean, win, n: Math.round(n) };
  }
  learn(K) {
    const btc = this.S.BTC; if (btc.n < WARMUP) return;
    while (this.lessonHead < this.lessons.length && this.lessons[this.lessonHead].due <= this.time) {
      const l = this.lessons[this.lessonHead++], s = this.S[l.coin]; if (!K[l.coin]) continue;
      const r = s.close / l.px - 1;
      for (const k of memKeys(l.lv)) { const m = this.mem.get(k) || [0, 0, 0]; m[0]++; m[1] += r; m[2] += r > 0 ? 1 : 0; this.mem.set(k, m); }
    }
    if (this.lessonHead > 5000) { this.lessons.splice(0, this.lessonHead); this.lessonHead = 0; }
    for (const c of this.coins) if (K[c] && this.S[c].n >= WARMUP) this.lessons.push({ coin: c, px: this.S[c].close, lv: situation(this.S[c], btc), due: this.time + HORIZON * HOUR });
  }

  // ---------- Guard ----------
  guard(d, coin) {
    const s = this.S[coin], btc = this.S.BTC, R = this.R;
    if (s.vol24 < R.minDayVolume) return ['thin market', `Only $${(s.vol24 / 1e6).toFixed(1)}M traded in 24 hours.`];
    if (btc.ret(24) < R.btcDrop) return ['market falling', `BTC is down ${pct(btc.ret(24))} in 24 hours.`];
    if (s.range > R.spikeAtr * s.prevAtr) return ['price spike', `Last hour moved ${(s.range / s.prevAtr).toFixed(1)}x more than normal.`];
    if ((d.cool[coin] || 0) > this.now) return ['cooldown', `Stop-loss on ${coin} less than ${R.cooldown} hours ago.`];
    const back = d.curve[d.curve.length - 25];
    if (back && d.curve.at(-1)[1] / back[1] - 1 < R.dayLoss) return ['daily loss limit', `This desk lost ${pct(d.curve.at(-1)[1] / back[1] - 1)} in 24 hours.`];
    return null;
  }
  // Every blocked trade is followed as a ghost, so we learn whether the Guard was right.
  followGhosts(K) {
    this.ghosts = this.ghosts.filter(g => {
      const k = K[g.coin]; if (!k) return true;
      if (!g.entry) { g.entry = k[1] * (1 + this.R.slip); g.stop = g.entry - g.stopDist; g.target = g.targetDist ? g.entry + g.targetDist : null; g.high = g.entry; }
      let out = null;
      if (k[3] <= g.stop) out = Math.min(k[1], g.stop);
      else if (g.target && k[2] >= g.target) out = Math.max(k[1], g.target);
      else if (this.time >= g.until) out = k[4];
      if (out === null) { g.high = Math.max(g.high, k[2]); if (g.trail) g.stop = Math.max(g.stop, g.high - g.trail); return true; }
      g.r = (out * (1 - this.R.slip) * (1 - this.R.fee) - g.entry * (1 + this.R.fee)) / g.stopDist;
      const b = this.blocks[g.rule]; b.done++; b.r += g.r; if (g.r <= 0) b.right++;
      this.ghostDone.push({ desk: g.desk, coin: g.coin, rule: g.rule, t: g.t, t1: this.now, r: g.r }); return false;
    });
  }

  // ---------- Sizer ----------
  size(d, coin, eq) {
    const s = this.S[coin], stopDist = this.R.stopAtr * s.dayAtr;
    const dollars = Math.min(eq * this.R.risk / (stopDist / s.close), eq * this.R.maxPos);
    return { dollars, stopDist, capped: dollars >= eq * this.R.maxPos * 0.999 };
  }

  decide(d, K) {
    const D = DESKS[d.id];
    for (const c in d.pos) {
      const p = d.pos[c], held = (this.now - p.t) / HOUR; let why = null;
      if (held >= D.maxHold) why = `Time limit: held for ${Math.round(D.maxHold / 24)} days.`;
      else if (d.id === 'leaders' && this.monday()) {
        const place = this.ranking().indexOf(c) + 1;
        if (place > D.keep) why = `No longer a leader: now number ${place}.`;
        else if (this.S[c].ret(D.look) < 0) why = 'Its month turned negative.';
      }
      if (why && !d.orders.some(o => o.coin === c)) d.orders.push({ side: 'sell', coin: c, why });
    }
    const wanted = [];
    for (const c of this.coins) {
      if (!K[c] || this.S[c].n < WARMUP || d.pos[c]) continue;
      const sig = this.scan(d.id, c); if (sig) wanted.push({ coin: c, ...sig });
    }
    if (!wanted.length) return;
    wanted.sort((a, b) => b.score - a.score || (a.coin < b.coin ? -1 : 1));
    const eq = this.equity(d); let free = this.R.maxOpen - Object.keys(d.pos).length, cash = d.cash;
    for (const w of wanted) {
      const { dollars, stopDist, capped } = this.size(d, w.coin, eq);
      const plan = { stopDist, targetDist: D.target ? D.target * stopDist : null, trail: D.trail ? D.trail * this.S[w.coin].dayAtr : null };
      const no = this.guardOn && this.guard(d, w.coin);
      if (no) {
        if (this.ghosts.some(g => g.desk === d.id && g.coin === w.coin)) continue;
        this.ghosts.push({ desk: d.id, coin: w.coin, rule: no[0], t: this.now, until: this.time + D.maxHold * HOUR, ...plan });
        const b = (this.blocks[no[0]] ||= { n: 0, done: 0, right: 0, r: 0 }); b.n++;
        this.log(d.id, w.coin, 'BLOCKED', `${w.why} Guard said no (${no[0]}): ${no[1]}`, { rule: no[0] });
        continue;
      }
      if (free <= 0) continue; // desk is full
      const use = Math.min(dollars, cash / (1 + this.R.fee) * 0.995); if (use < eq * 0.02) continue;
      free--; cash -= use * (1 + this.R.fee);
      d.orders.push({ side: 'buy', coin: w.coin, dollars: use, ...plan, why: `${w.why} Size: $${Math.round(use).toLocaleString('en-US')}, ${capped ? 'the 25% maximum' : 'about 1% at risk'}.` });
    }
  }

  // ---------- Auditor ----------
  auditor(d) {
    const e = this.equity(d); d.curve.push([this.now, e]);
    d.peak = Math.max(d.peak, e); d.maxDD = Math.min(d.maxDD, e / d.peak - 1);
    // Rebuild the balance from the trade list alone and compare.
    let own = this.R.startCash; own += (d.booked ||= { n: 0, sum: 0 }).sum;
    while (d.booked.n < d.trades.length) { const x = d.trades[d.booked.n++].pnl; d.booked.sum += x; own += x; }
    for (const c in d.pos) own += d.pos[c].qty * this.S[c].close - d.pos[c].cost;
    this.audit.checks++; this.audit.worst = Math.max(this.audit.worst, Math.abs(own - e));
  }

  stats(id) {
    const d = this.desks[id], T = d.trades, w = T.filter(t => t.pnl > 0), l = T.filter(t => t.pnl <= 0);
    const sum = a => a.reduce((s, t) => s + t.pnl, 0), eq = this.equity(d);
    return { equity: eq, ret: eq / this.R.startCash - 1, maxDD: d.maxDD, trades: T.length, wins: w.length, winRate: T.length ? w.length / T.length : null, pf: l.length ? sum(w) / -sum(l) : null, avgR: T.length ? T.reduce((s, t) => s + t.r, 0) / T.length : null, fees: d.fees, open: Object.keys(d.pos).length };
  }
}

export const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
export const pct = (x, n = 1) => `${x >= 0 ? '+' : '−'}${(Math.abs(x) * 100).toFixed(n)}%`;
export const short = x => x.toLocaleString('en-US', { maximumSignificantDigits: x >= 1000 ? 6 : 4 });

// Turns { BTC: [[t,o,h,l,c,v],...] } into one list of hours for step().
export function* hoursOf(data) {
  const at = Object.fromEntries(Object.keys(data).map(c => [c, 0]));
  if (!Object.values(data).some(a => a.length)) return;
  let t = Math.min(...Object.values(data).filter(a => a.length).map(a => a[0][0]));
  const end = Math.max(...Object.values(data).filter(a => a.length).map(a => a.at(-1)[0]));
  for (; t <= end; t += HOUR) {
    const K = {}; let any = false;
    for (const c in at) { const a = data[c]; while (at[c] < a.length && a[at[c]][0] < t) at[c]++; if (at[c] < a.length && a[at[c]][0] === t) { K[c] = a[at[c]++]; any = true; } }
    if (any && K.BTC) yield [t, K];
  }
}
