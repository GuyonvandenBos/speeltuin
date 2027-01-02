// What is each desk doing right now, in plain words? This file only READS the desks.
// It uses closed candles, like the decisions themselves, and never changes a trade.
import { HOUR, RULES, DESKS, COINS, situation, pct } from './engine.js';

const H4 = 4 * HOUR, WEEK = 168 * HOUR, MONDAY = Date.UTC(2024, 0, 1); // a Monday, 00:00 UTC
const NEED = 2 * (RULES.fee + RULES.slip) + DESKS.memory.edge;
const gap = (x, n = 1) => `${(Math.abs(x) * 100).toFixed(n)}%`;
const names = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
export const nextMonday = t => MONDAY + Math.ceil((t - MONDAY + 1) / WEEK) * WEEK;
export const nextFour = t => (Math.floor(t / H4) + 1) * H4;

// Returns { state, text }. when: turns a time into words for the reader.
export function doing(id, floor, extra, when) {
  const d = id === 'breakout' ? extra.desk : floor.desks[id], held = Object.values(d.pos), buys = d.orders.filter(o => !o.close && o.side !== 'sell'), sells = d.orders.filter(o => o.close || o.side === 'sell');
  const out = [];
  if (sells.length) out.push(`Closes ${names(sells.map(o => o.coin))} at the next price.`);
  if (buys.length) out.push(`${buys.some(o => o.side === -1) ? 'Opens' : 'Buys'} ${names(buys.map(o => o.coin))} at the next price.`);
  if (held.length) {
    const group = (w, side) => { const c = held.filter(p => (p.side === -1) === side && !sells.some(o => o.coin === p.coin)).map(p => p.coin); return c.length ? `${w} ${names(c)}` : null; };
    const s = [group('bets on a fall in', true), group('holds', false)].filter(Boolean).join(', and '); if (s) out.push(`${s[0].toUpperCase()}${s.slice(1)}.`);
  }
  const room = RULES.maxOpen - held.length - buys.length + sells.length;
  out.push(room <= 0 ? 'That is the maximum, so no new trades for now.' : id === 'breakout' ? breakout(extra, d, when) : WAIT[id](floor, d, when));
  return { state: buys.length ? 'Buying' : sells.length ? 'Selling' : held.length ? 'In the market' : 'Waiting', text: out.join(' ') };
}

const btcGap = f => f.S.BTC.sma200 / f.S.BTC.close - 1; // above 0: Bitcoin is below its average
const no = g => (g ? ` The Guard would block it now: ${g[0]}.` : '');
const free = (f, d) => COINS.filter(c => f.S[c].n && !d.pos[c] && !d.orders.some(o => o.coin === c));

const WAIT = {
  trend(f, d) {
    const near = free(f, d).map(c => ({ c, x: Math.max(f.S[c].highBefore(DESKS.trend.look), f.S[c].h.at(-1)) / f.S[c].close - 1 })) // what the next hour has to beat
      .sort((a, b) => a.x - b.x)[0], up = btcGap(f);
    const coin = !near ? '' : `Closest to a new 30-day high: ${near.c}, which has to rise ${gap(near.x)}.`;
    return up > 0 ? `First Bitcoin has to get back above its 200-hour average, ${gap(up)} higher. ${coin}` : coin + (near ? no(f.guard(d, near.c)) : '');
  },
  leaders(f, d, when) {
    const look = DESKS.leaders.look, top = f.ranking().slice(0, DESKS.leaders.top), good = top.filter(c => f.S[c].ret(look) > 0), fresh = good.filter(c => !d.pos[c]), up = btcGap(f);
    const why = [up > 0 ? `Bitcoin is ${gap(up)} below its 200-hour average` : null, good.length ? null : `even the top 3 (${names(top)}) lost value this month`].filter(Boolean);
    return `Next choice: ${when(nextMonday(f.now))}. ${why.length ? `If that were now, it would buy nothing: ${why.join(', and ')}.` : fresh.length ? `If that were now, it would pick ${names(fresh.map(c => `${c} (${pct(f.S[c].ret(look), 0)} this month)`))}.` : 'If that were now, it would buy nothing new.'}`;
  },
  memory(f, d) {
    const all = free(f, d).map(c => ({ c, ...f.recall(situation(f.S[c], f.S.BTC)) })).sort((a, b) => b.mean - a.mean), ok = all.filter(e => e.n >= 200 && e.win >= 0.5), e = ok[0] || all[0];
    if (!e) return '';
    return `Best match now: ${e.c}. Similar hours ${e.mean >= 0 ? 'gained' : 'lost'} ${gap(e.mean, 2)} on average in two days, and it needs a gain of ${gap(NEED, 1)}.${e.mean < NEED ? '' : ok.length ? no(f.guard(d, e.c)) : e.n < 200 ? ' But it happened too rarely to trust.' : ' But it went down more often than up.'}`;
  },
  monkey: () => 'Rolls the dice for every coin, every hour.',
};

function breakout(x, d, when) {
  const near = COINS.filter(c => x.S[c].bars.length && !d.pos[c] && !d.orders.some(o => o.coin === c)).map(c => {
    const s = x.S[c], up = s.ema > s.emaWas; // it only trades along with the long-term trend
    return { c, up, x: up ? Math.max(...s.bars.map(b => b.h)) / s.last - 1 : 1 - Math.min(...s.bars.map(b => b.l)) / s.last };
  }).sort((a, b) => a.x - b.x)[0];
  return `Next look: ${when(nextFour(x.now))}.${near ? ` Closest to breaking out: ${near.c}, ${near.x <= 0 ? 'already past the edge' : `${gap(near.x)} away`}, ${near.up ? 'upwards' : 'downwards'}.${no(x.guard(near.c))}` : ''}`;
}
