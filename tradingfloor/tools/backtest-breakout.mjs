// Backtest of the Breakout desk only; writes results-breakout.json.
//   node tools/backtest-breakout.mjs <cache folder>
// The rules came from a public demo and were not tuned here, so neither period was used to choose settings.
import fs from 'node:fs';
import path from 'node:path';
import { hoursOf } from '../engine.js';
import { Breakout } from '../breakout.js';
import { load } from './data.mjs';

const U = Date.UTC, END = U(2026, 11, 26);
const PERIODS = { tuning: [U(2023, 1, 1), U(2025, 0, 1)], exam: [U(2025, 0, 1), END] }; // the same periods as the other desks
const cache = process.argv[2]; if (!cache) throw new Error('Give a cache folder.');
const [old, main] = await Promise.all([load(path.join(cache, '2022'), U(2022, 9, 1), U(2023, 0, 1)), load(cache, U(2023, 0, 1), END)]);
const hours = [...hoursOf(Object.fromEntries(Object.keys(main).map(c => [c, [...old[c], ...main[c]]])))];
const round = (x, n = 4) => (x === null ? null : +x.toFixed(n));
const run = ([from, to], opts) => { const f = new Breakout({ tradeFrom: from, ...opts }); for (const [t, K] of hours) { if (t >= to) break; f.step(t, K); } return f; };

const out = { periods: {} };
for (const [name, period] of Object.entries(PERIODS)) {
  const f = run(period), s = f.stats(), T = f.desk.trades;
  const p = { desk: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, round(v)])), blocks: {}, curve: [], sides: {} };
  for (let i = 0; i < f.desk.curve.length; i += 24 * 5) p.curve.push(Math.round(f.desk.curve[i][1]));
  for (const [k, side] of [['long', 1], ['short', -1]]) { const x = T.filter(t => t.side === side); p.sides[k] = { trades: x.length, pnl: Math.round(x.reduce((a, t) => a + t.pnl, 0)) }; }
  for (const [k, b] of Object.entries(f.blocks)) p.blocks[k] = { n: b.n, done: b.done, right: b.right, r: round(b.r, 1) };
  // Control: 200 desks that flip a coin for up or down, about as often, with the same stops, size, Guard and costs.
  const often = f.journal.filter(x => x.act !== 'SELL').length / f.looks, luck = [];
  for (let seed = 1; seed <= 200; seed++) luck.push(run(period, { luck: { p: often, seed } }).stats());
  const r = luck.map(x => x.ret).sort((a, b) => a - b);
  p.coinflips = { n: 200, p5: round(r[10]), p50: round(r[100]), p95: round(r[189]), trades: luck.map(x => x.trades).sort((a, b) => a - b)[100] };
  p.desk.beats = round(r.filter(x => x < s.ret).length / 200, 3); p.audit = f.audit.worst; out.periods[name] = p;
  console.log(name, JSON.stringify({ ...p, curve: p.curve.length }));
}
fs.writeFileSync(new URL('../results-breakout.json', import.meta.url), JSON.stringify(out));
