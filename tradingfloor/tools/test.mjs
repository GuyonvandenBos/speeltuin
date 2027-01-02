// node tools/test.mjs <cache folder>   (the same folder as backtest.mjs)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Floor, HOUR, WARMUP, COINS, DESK_IDS, RULES, hoursOf } from '../engine.js';
import { load } from './data.mjs';
import { Breakout, B } from '../breakout.js';
import { doing } from '../now.js';

const from = Date.UTC(2024, 1, 1), to = Date.UTC(2024, 6, 1);
const data = await load(process.argv[2], Date.UTC(2023, 0, 1), Date.UTC(2026, 11, 26));
const cut = (a, b) => [...hoursOf(Object.fromEntries(COINS.map(c => [c, data[c].filter(k => k[0] >= a && k[0] < b)])))];
const first = from - (WARMUP + 1) * HOUR, play = (hours, o) => { const f = new Floor({ tradeFrom: from, ...o }); for (const x of hours) f.step(...x); return f; };
const all = cut(first, to), full = play(all), plain = f => JSON.stringify(f.journal);
const test = (name, fn) => { fn(); console.log('ok  ' + name); };

test('there are trades, sells and blocks to test', () => { for (const a of ['BUY', 'SELL', 'BLOCKED']) assert(full.journal.some(x => x.act === a), a); });
test('same prices give exactly the same journal', () => assert.equal(plain(play(all)), plain(full)));
test('no peeking: a changed future does not change the past', () => {
  const at = Date.UTC(2024, 3, 15), wild = all.map(([t, K]) => t < at ? [t, K] : [t, Object.fromEntries(Object.entries(K).map(([c, k]) => [c, [k[0], k[1] * 3, k[2] * 3, k[3] * 3, k[4] * 3, k[5]]]))]);
  const past = f => f.journal.filter(x => x.t <= at); assert(past(full).length > 20); assert.deepEqual(past(play(wild)), past(full));
});
test('nothing is traded before the opening hour', () => assert(full.journal.every(x => x.t >= from)));
test('buys fill at the open of the hour after the decision', () => { for (const x of full.journal.filter(x => x.act === 'BUY')) { const k = data[x.coin].find(k => k[0] === x.t - HOUR); assert(Math.abs(x.price - k[1] * (1 + RULES.slip)) < 1e-9 * x.price); } });
test('sells are inside that hour\'s real price range', () => { for (const x of full.journal.filter(x => x.act === 'SELL')) { const k = data[x.coin].find(k => k[0] === x.t - HOUR), raw = x.price / (1 - RULES.slip); assert(raw <= k[2] * (1 + 1e-9) && raw >= k[3] * (1 - 1e-9), x.coin); } });
test('cash never goes below zero, never more than 4 coins, balances add up', () => {
  const f = new Floor({ tradeFrom: from }); for (const x of all) { f.step(...x); for (const id of DESK_IDS) { assert(f.desks[id].cash >= -1e-6); assert(Object.keys(f.desks[id].pos).length <= RULES.maxOpen); } }
  assert(f.audit.worst < 0.01);
});
test('stop and target in the same hour counts as the stop', () => {
  const f = new Floor({ coins: ['BTC'] }), d = f.desks.memory; d.pos.BTC = { coin: 'BTC', qty: 1, entry: 100, cost: 100.1, stop: 90, firstStop: 90, target: 110, high: 100, t: 0, risk: 10 };
  f.now = HOUR; f.exits(d, { BTC: [0, 100, 120, 80, 100, 1] }); assert.equal(d.trades[0].kind, 'stop'); assert(d.trades[0].pnl < 0);
});
test('a price gap below the stop fills at the worse price', () => {
  const f = new Floor({ coins: ['BTC'] }), d = f.desks.memory; d.pos.BTC = { coin: 'BTC', qty: 1, entry: 100, cost: 100.1, stop: 90, firstStop: 90, target: 110, high: 100, t: 0, risk: 10 };
  f.now = HOUR; f.exits(d, { BTC: [0, 70, 75, 65, 72, 1] }); assert(d.trades[0].exit < 70.01);
});
test('a coin without prices for some hours does not break anything', () => { const f = play(all.map(([t, K], i) => { if (i % 50 < 8) { const { ETH, ...rest } = K; return [t, rest]; } return [t, K]; })); assert(f.audit.worst < 0.01); });
test('the memory table for a replay never comes from after its start', () => { const m = JSON.parse(fs.readFileSync(new URL('../memory.json', import.meta.url))); assert.deepEqual(m.map(x => x.asof), [Date.UTC(2026, 8, 1), Date.UTC(2026, 11, 27)]); });

// ---------- Breakout desk ----------
const early = cut(Date.UTC(2023, 9, 1), to), playB = (hours, o) => { const f = new Breakout({ tradeFrom: from, ...o }); for (const x of hours) f.step(...x); return f; }, bo = playB(early);
test('breakout: trades both ways, and the books balance', () => { assert(bo.desk.trades.some(x => x.side === 1) && bo.desk.trades.some(x => x.side === -1)); assert(bo.audit.worst < 0.01); });
test('breakout: extra older prices do not change the result', () => assert.equal(plain(playB(cut(Date.UTC(2023, 1, 1), to))), plain(bo)));
test('breakout: no peeking', () => {
  const at = Date.UTC(2024, 3, 15), wild = early.map(([t, K]) => t < at ? [t, K] : [t, Object.fromEntries(Object.entries(K).map(([c, k]) => [c, [k[0], k[1] / 3, k[2] / 3, k[3] / 3, k[4] / 3, k[5]]]))]);
  const past = f => f.journal.filter(x => x.t <= at); assert(past(bo).length > 20); assert.deepEqual(past(playB(wild)), past(bo));
});
test('breakout: decides only every four hours, after the opening hour', () => { for (const x of bo.journal) { assert(x.t >= from); if (x.act === 'BLOCKED') assert.equal(x.t % (4 * HOUR), 0); if (x.act === 'BUY') assert.equal((x.t - HOUR) % (4 * HOUR), 0); } });
test('breakout: cash never below zero, never more than 4 coins', () => { const f = new Breakout({ tradeFrom: from }); for (const x of early) { f.step(...x); assert(f.desk.cash >= -1e-6); assert(Object.keys(f.desk.pos).length <= RULES.maxOpen); } });
test('breakout: a short by hand', () => {
  const f = new Breakout({ coins: ['BTC'], tradeFrom: 0 }), d = f.desk; f.now = HOUR; f.time = 0;
  d.orders = [{ coin: 'BTC', side: -1, dollars: 1000, dist: 10, why: '' }]; f.fill({ BTC: [0, 100, 100, 100, 100, 1] });
  const p = d.pos.BTC, q = 1000 / (100 * (1 - RULES.slip)); assert(Math.abs(p.qty - q) < 1e-9 && p.stop > p.entry);
  f.stops({ BTC: [0, 100, 101, 80, 80, 1] }); f.close('BTC', 80, '', 'signal'); // price falls 20%: a short earns
  const want = q * (p.entry - 80 * (1 + RULES.slip)) - 1000 * RULES.fee - q * 80 * (1 + RULES.slip) * RULES.fee - q * p.entry * B.borrow;
  assert(Math.abs(d.trades[0].pnl - want) < 1e-9 && want > 190); assert(Math.abs(d.cash - 10000 - want) < 1e-9);
});
test('breakout: a price gap over a short\'s stop fills at the worse price', () => {
  const f = new Breakout({ coins: ['BTC'], tradeFrom: 0 }), d = f.desk; f.now = HOUR; f.time = 0; d.orders = [{ coin: 'BTC', side: -1, dollars: 1000, dist: 10, why: '' }]; f.fill({ BTC: [0, 100, 100, 100, 100, 1] });
  f.stops({ BTC: [0, 130, 131, 129, 130, 1] }); assert(d.trades[0].exit > 130 && d.trades[0].r < -2.5);
});

// ---------- what each desk is doing now ----------
test('now: reading the desks changes nothing, and the words match what happens next', () => {
  const f = new Floor({ tradeFrom: from }), x = new Breakout({ tradeFrom: from }), said = {}, n = { trend: 0, breakout: 0, leaders: 0, states: new Set() }, iso = t => new Date(t).toISOString();
  const away = (s, re) => { const m = s?.match(re); return m ? parseFloat(m[1]) / 100 - 0.0005 : null; };
  for (const [t, K] of early) {
    const was = Object.fromEntries(COINS.map(c => [c, [f.S[c].close, x.S[c].last]])); if (t >= first) f.step(t, K); x.step(t, K); if (!f.started) continue;
    const buys = d => d.orders.filter(o => !o.close && o.side !== 'sell');
    for (const o of buys(f.desks.trend)) { const a = away(said.trend, /has to rise ([\d.]+)%/); if (a !== null) { n.trend++; assert(f.S[o.coin].close / was[o.coin][0] - 1 >= a, 'trend moved less than it said was needed'); } }
    for (const o of buys(f.desks.leaders)) if (said.leaders) { const m = said.leaders.match(/Next choice: (\S+)\. /); if (m) { n.leaders++; assert.equal(m[1], iso(f.now)); } }
    if (f.now % (4 * HOUR) === 0) { for (const o of buys(x.desk)) { const a = away(said.four, /([\d.]+)% away/); if (a !== null && !said.held.includes(o.coin)) { n.breakout++; assert(Math.abs(x.S[o.coin].last / said.px[o.coin] - 1) >= a, 'breakout moved less than it said was needed'); } } }
    for (const id of [...DESK_IDS, 'breakout']) {
      const d = id === 'breakout' ? x.desk : f.desks[id], w = doing(id, f, x, iso); n.states.add(w.state); said[id] = w.text;
      assert(!/undefined|NaN|Infinity|null/.test(w.text) && w.text.length > 10, w.text); assert.equal(w.state === 'Buying', buys(d).length > 0); assert.equal(w.state === 'Waiting', !d.orders.length && !Object.keys(d.pos).length);
      if (/First Bitcoin|it would buy nothing: Bitcoin/.test(w.text)) assert(f.S.BTC.close < f.S.BTC.sma200);
    }
    if (f.now % (4 * HOUR) === 0) { said.four = said.breakout; said.held = Object.keys(x.desk.pos); said.px = Object.fromEntries(COINS.map(c => [c, x.S[c].last])); }
  }
  assert.equal(plain(f), plain(full)); assert.equal(plain(x), plain(bo)); assert.equal(n.states.size, 4); assert(n.trend > 3 && n.leaders > 0 && n.breakout > 10, JSON.stringify([n.trend, n.leaders, n.breakout]));
});
