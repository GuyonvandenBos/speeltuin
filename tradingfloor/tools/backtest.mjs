// Runs the engine over four years of real prices and writes results.json for the app (and memory.json, only if it is missing).
//   node tools/backtest.mjs <cache folder>
// Tuning period: the settings were chosen here. Exam period: run once with the settings frozen.
import fs from 'node:fs';
import { Floor, DESK_IDS, HOUR, hoursOf } from '../engine.js';
import { load } from './data.mjs';

const START = Date.UTC(2023, 0, 1), LAUNCH = Date.UTC(2026, 11, 27), SNAP = Date.UTC(2026, 8, 1);
const PERIODS = { tuning: [Date.UTC(2023, 1, 1), Date.UTC(2025, 0, 1)], exam: [Date.UTC(2025, 0, 1), Math.min(Date.now(), Date.UTC(2026, 11, 26))] };
const cache = process.argv[2]; if (!cache) throw new Error('Give a cache folder.');
const data = await load(cache, START, Math.min(LAUNCH, Math.floor(Date.now() / HOUR) * HOUR));
const hours = [...hoursOf(data)];
const round = (x, n = 4) => (x === null ? null : +x.toFixed(n));

function run(from, to, opts) {
  const f = new Floor({ tradeFrom: from, ...opts });
  for (const [t, K] of hours) { if (t >= to) break; f.step(t, K); }
  return f;
}
const drawdown = curve => { let top = 0, dd = 0; for (const x of curve) { top = Math.max(top, x); dd = Math.min(dd, x / top - 1); } return dd; };

const out = { made: new Date().toISOString().slice(0, 10), periods: {} };
for (const [name, [from, to]] of Object.entries(PERIODS)) {
  const f = run(from, to), off = run(from, to, { guard: false });
  const p = { from, to, desks: {}, noGuard: {}, blocks: {}, curves: { t: [] } };
  for (const id of DESK_IDS) {
    const s = f.stats(id); p.desks[id] = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, round(v)]));
    p.noGuard[id] = round(off.stats(id).ret); p.curves[id] = [];
  }
  const B = f.bench.curve; p.curves.btc = []; p.curves.basket = [];
  for (let i = 0; i < B.length; i += 24 * 5) {
    p.curves.t.push(B[i][0]); p.curves.btc.push(Math.round(B[i][1])); p.curves.basket.push(Math.round(B[i][2]));
    for (const id of DESK_IDS) p.curves[id].push(Math.round(f.desks[id].curve[i][1]));
  }
  p.btc = { ret: round(B.at(-1)[1] / 1e4 - 1), maxDD: round(drawdown(B.map(x => x[1]))) };
  p.basket = { ret: round(B.at(-1)[2] / 1e4 - 1), maxDD: round(drawdown(B.map(x => x[2]))) };
  for (const [k, b] of Object.entries(f.blocks)) p.blocks[k] = { n: b.n, done: b.done, right: b.right, r: round(b.r, 1) };
  // Luck: 200 monkeys with different dice, same Guard and Sizer.
  const luck = [];
  for (let s = 1; s <= 200; s++) luck.push(run(from, to, { seed: s, only: ['monkey'] }).stats('monkey').ret);
  luck.sort((a, b) => a - b);
  p.monkeys = { n: 200, p5: round(luck[10]), p50: round(luck[100]), p95: round(luck[189]) };
  for (const id of DESK_IDS) p.desks[id].beats = round(luck.filter(x => x < f.stats(id).ret).length / luck.length, 3);
  p.audit = f.audit.worst; out.periods[name] = p;
  const pc = x => (x === null ? '-' : (x * 100).toFixed(1) + '%').padStart(8);
  console.log(`\n${name} ${new Date(from).toISOString().slice(0, 10)} to ${new Date(to).toISOString().slice(0, 10)}   (audit difference ${f.audit.worst.toExponential(1)})`);
  for (const id of DESK_IDS) { const s = p.desks[id]; console.log(id.padEnd(8), pc(s.ret), 'worst dip', pc(s.maxDD), 'trades', String(s.trades).padStart(4), 'win', pc(s.winRate), 'pf', s.pf?.toFixed(2), 'beats', pc(s.beats), 'of monkeys, no guard', pc(p.noGuard[id])); }
  console.log('BTC', pc(p.btc.ret), pc(p.btc.maxDD), ' basket', pc(p.basket.ret), pc(p.basket.maxDD), ' monkeys p5/50/95', pc(p.monkeys.p5), pc(p.monkeys.p50), pc(p.monkeys.p95));
  for (const [k, b] of Object.entries(p.blocks)) console.log('  guard', k.padEnd(17), b.n, 'blocked, right', pc(b.right / b.done), 'ghost result', b.r, 'R');
}
const table = to => { const f = run(Infinity, to, { only: [] }); return Object.fromEntries([...f.mem].map(([k, m]) => [k, [m[0], +m[1].toFixed(4), m[2]]])); };
const root = new URL('..', import.meta.url);
fs.writeFileSync(new URL('results.json', root), JSON.stringify(out));
// The live game starts from this table. Changing it after launch would rewrite the live history.
const mem = new URL('memory.json', root);
if (!fs.existsSync(mem)) fs.writeFileSync(mem, JSON.stringify([{ asof: SNAP, table: table(SNAP) }, { asof: LAUNCH, table: table(LAUNCH) }]));
