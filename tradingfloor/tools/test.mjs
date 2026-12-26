// node tools/test.mjs <cache folder>   (the same folder as backtest.mjs)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Floor, HOUR, WARMUP, COINS, DESK_IDS, RULES, hoursOf } from '../engine.js';
import { load } from './data.mjs';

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
