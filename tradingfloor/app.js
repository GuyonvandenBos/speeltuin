import { Floor, COINS, DESKS as FIRST, DESK_IDS as FIRST_IDS, RULES, HOUR, WARMUP, hoursOf, pct, short } from './engine.js';
import { Breakout, BREAKOUT, HISTORY, valueOf } from './breakout.js';
import { doing } from './now.js';

const LAUNCH = Date.UTC(2026, 11, 27); // first hour of the live game; settings were fixed before this
const LATER = Date.UTC(2026, 11, 28); // first hour of the Breakout desk, which was added later
const DESKS = { ...FIRST, breakout: BREAKOUT }, DESK_IDS = [...FIRST_IDS, 'breakout'];
const API = 'https://data-api.binance.vision/api/v3/';
const $ = id => document.getElementById(id);
const DAY = 24 * HOUR;
const money = (x, d = 0) => `${x < 0 ? '−' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const signed = x => `${x >= 0 ? '+' : '−'}$${Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const tone = x => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const soon = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Small DOM helper. Text always goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e[k] = v; else if (v != null) e.setAttribute(k, v); }
  e.append(...kids.filter(x => x != null)); return e;
}
const key = c => h('i', { class: 'key', style: `--k:var(--${c})` });
const s = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };

// ---------- prices ----------
let clockGap = 0;
const now = () => Date.now() + clockGap;
async function ask(path) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(API + path); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
}
const DATA = {}; // coin -> closed hourly candles, oldest first
async function fetchFrom(coin, from) {
  const rows = [];
  for (let t = from; t + HOUR <= now();) {
    const k = await ask(`klines?symbol=${coin}USDT&interval=1h&limit=1000&startTime=${t}`);
    for (const x of k) if (x[6] < now()) rows.push([x[0], +x[1], +x[2], +x[3], +x[4], Math.round(+x[7])]);
    if (k.length < 1000) break; t = k.at(-1)[0] + HOUR;
  }
  return rows;
}
// All coins have to arrive: a missing coin would change the trades.
async function need(from) {
  const got = await Promise.all(COINS.map(async c => {
    const a = DATA[c];
    if (!a?.length) return [c, await fetchFrom(c, from)];
    const early = a[0][0] > from ? (await fetchFrom(c, from)).filter(k => k[0] < a[0][0]) : [];
    return [c, [...early, ...a, ...await fetchFrom(c, a.at(-1)[0] + HOUR)]];
  }));
  for (const [c, a] of got) DATA[c] = a;
}

// ---------- running ----------
let floor = null, extra = null, first = 0, mode = 'live', memories = null, queue = [], playing = null, speed = 1, live = {}, filter = '', shown = 40, run = 0, ready = false;
const SPEEDS = [['1×', 12], ['2×', 24], ['5×', 72]];

function build(from) {
  const m = memories.filter(x => x.asof <= from).at(-1); // never let the Memory desk peek ahead
  floor = new Floor({ tradeFrom: from, memory: m?.table });
  extra = new Breakout({ tradeFrom: mode === 'live' ? LATER : from });
  first = from - (WARMUP + 1) * HOUR; // the first four desks start here; Breakout needs older candles too
  queue = [...hoursOf(DATA)];
}
const next = () => { const x = queue.shift(); if (x) { if (x[0] >= first) floor.step(...x); extra.step(...x); } return !!x; };

async function start(m) {
  const me = ++run; mode = m; ready = false; stop(); live = {}; shown = 40;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === m);
  $('player').hidden = m === 'live'; $('status').textContent = 'Loading prices…';
  try {
    clockGap = (await ask('time')).serverTime - Date.now();
    memories ||= await (await fetch('memory.json')).json();
    const from = m === 'live' ? LAUNCH : Math.floor(now() / HOUR) * HOUR - m * DAY;
    await need(from - Math.max(HISTORY + 4 * HOUR, (WARMUP + 1) * HOUR)); if (me !== run) return;
    build(from); ready = true;
    if (m === 'live') {
      const upTo = Math.min(...COINS.map(c => DATA[c].at(-1)[0])); // tick() handles hours that are not complete yet
      while (queue.length && queue[0][0] <= upTo) next();
      render(); await tick();
    }
    else { while (queue.length && queue[0][0] + HOUR < from) next(); play(); }
  } catch (e) {
    if (me !== run) return;
    $('status').textContent = 'No prices right now.'; note('Could not load the prices from Binance. Check your connection and try again.', 'Try again', () => start(m)); console.error(e);
  }
}
function note(text, label, act) { $('note').hidden = !text; $('note').replaceChildren(text || '', ...(label ? [' ', h('button', { class: 'more', onclick: act }, label)] : [])); }

function stop() { cancelAnimationFrame(playing); playing = null; $('pause').textContent = 'Play'; }
function play() {
  let last = performance.now(), owed = 0, drawn = 0; $('pause').textContent = 'Pause';
  const frame = t => {
    owed += Math.min(100, t - last) / 1000 * SPEEDS[speed][1]; last = t; let more = true;
    while (owed >= 1 && more) { more = next(); owed--; }
    if (t - drawn > 120 || !more) { render(); drawn = t; }
    if (more) playing = requestAnimationFrame(frame); else stop();
  };
  playing = requestAnimationFrame(frame);
}

// Live: newest prices every 10 seconds, new candles as soon as they close.
let busy = false;
async function tick() {
  if (busy || mode !== 'live' || !ready || document.hidden) return; // one refresh at a time
  const me = run; busy = true;
  try {
    const hour = Math.floor(now() / HOUR) * HOUR - HOUR; // newest hour that has closed
    if (hour > floor.time) {
      await need(DATA.BTC[0][0]); if (me !== run) return;
      // Wait until every coin has its candle; after ten minutes go on without the missing ones.
      const upTo = now() - hour - HOUR > 10 * 60e3 ? hour : Math.min(...COINS.map(c => DATA[c].at(-1)[0]));
      queue = [...hoursOf(Object.fromEntries(COINS.map(c => [c, DATA[c].filter(k => k[0] > floor.time && k[0] <= upTo)])))]; while (next());
    }
    const p = await ask('ticker/price?symbols=' + encodeURIComponent(JSON.stringify(COINS.map(c => c + 'USDT')))); if (me !== run) return;
    live = Object.fromEntries(p.map(x => [x.symbol.slice(0, -4), +x.price])); render();
  } catch (e) { if (me === run) $('status').textContent = 'Connection lost, trying again…'; }
  finally { busy = false; }
}
setInterval(tick, 10000); document.addEventListener('visibilitychange', tick);

// ---------- drawing ----------
const priceOf = c => live[c] || floor.S[c].close;
const worth = d => { let e = d.cash; for (const c in d.pos) e += valueOf(d.pos[c], priceOf(c)); return e; };
// The two engines side by side, as one floor.
const desk = id => (id === 'breakout' ? extra.desk : floor.desks[id]);
const since = id => (id === 'breakout' ? extra.tradeFrom : floor.tradeFrom);
let merged = { key: '' };
function J() {
  const k = [run, floor.journal.length, extra.journal.length].join();
  if (merged.key !== k) merged = { key: k, list: [...floor.journal, ...extra.journal].sort((a, b) => a.t - b.t) };
  return merged.list;
}
function blocks() {
  const out = {};
  for (const b of [floor.blocks, extra.blocks]) for (const k in b) { const o = out[k] ||= { n: 0, done: 0, right: 0, r: 0 }; for (const f in o) o[f] += b[k][f]; }
  return out;
}
const WORD = x => (x.act === 'BLOCKED' ? 'Blocked' : x.side === -1 ? (x.act === 'BUY' ? 'Shorted' : 'Closed short') : x.act === 'BUY' ? 'Bought' : 'Sold');

function render() {
  const f = floor, open = !!f.started, t = mode === 'live' ? now() : f.now;
  $('status').textContent = mode === 'live'
    ? (now() < LAUNCH ? `Live game opens ${when(LAUNCH)}` : `Live since ${date(LAUNCH)} · next decision ${new Date(Math.ceil(now() / HOUR) * HOUR).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)
    : `Replay · ${when(t)}`;
  if (mode === 'live' && !J().length) note(now() < LAUNCH ? 'The live game has not opened yet.' : 'The live game has just started, and good setups can take days.', 'Watch the last 30 days', () => start('30'));
  else if (mode !== 'live') note('Real prices, pretend trades, played back fast. No desk was tuned on these prices.');
  else note('');
  board(); agents(); positions(); journal(); guard();
  lines($('curve'), open ? series() : []);
}

// One line per desk: what it is doing now. Before its first decision there is nothing to tell.
function now1(id) {
  if (id === 'breakout' ? !extra.desk.curve.length : !floor.started) return null;
  const x = doing(id, floor, extra, soon); return h('p', { class: 'doing' }, h('b', {}, `${x.state}. `), x.text);
}

function board() {
  const f = floor, rows = DESK_IDS.map(id => ({ id, e: worth(desk(id)), st: desk(id) }));
  rows.sort((a, b) => b.e - a.e);
  const btc = f.bench ? priceOf('BTC') / f.bench.btc - 1 : 0;
  $('board').replaceChildren(...rows.map(({ id, e, st }) => {
    const r = e / RULES.startCash - 1, w = st.trades.filter(x => x.pnl > 0).length;
    return h('div', { class: 'desk' }, h('div', {}, key(id), h('b', {}, DESKS[id].name)), h('div', { class: 'num' }, money(e)),
      h('div', { class: 'dim' }, `${DESKS[id].idea} ${mode === 'live' && id === 'breakout' ? `${now() < LATER ? 'Starts' : 'Since'} ${date(LATER)}. ` : ''}${st.trades.length ? `${w} of ${st.trades.length} trades won.` : 'No closed trades yet.'}`), h('div', { class: `num ${tone(r)}` }, pct(r)), now1(id));
  }), h('div', { class: 'desk' }, h('div', {}, key('btc'), h('b', {}, 'Just holding BTC')), h('div', { class: 'num' }, money(RULES.startCash * (1 + btc))), h('div', { class: 'dim' }, 'The score to beat.'), h('div', { class: `num ${tone(btc)}` }, pct(btc))));
}

const hot = {};
function agents() {
  const f = floor, all = J(), buys = all.filter(x => x.act === 'BUY'), sells = all.filter(x => x.act === 'SELL'), bl = all.filter(x => x.act === 'BLOCKED'), worst = Math.max(f.audit.worst, extra.audit.worst);
  const last = a => a.at(-1), hours = f.started ? Math.round((f.now - f.started) / HOUR) + 1 : 0, lb = last(buys), lx = last(all.filter(x => x.act !== 'BLOCKED')), lk = last(bl);
  const list = [
    ['Scanner', (hours * COINS.length).toLocaleString('en-US'), 'coin-hours checked', hours],
    ['Guard', bl.length, lk ? `Last: ${lk.coin}, ${lk.rule}` : 'Nothing blocked yet', bl.length],
    ['Sizer', lb ? money(lb.dollars) : '–', lb ? `for ${lb.coin}, last buy` : 'No buys yet', buys.length],
    ['Executor', buys.length + sells.length, lx ? `Last: ${WORD(lx).toLowerCase()} ${lx.coin}` : 'orders filled', buys.length + sells.length],
    ['Logger', all.length, 'reasons written down', all.length],
    ['Auditor', worst < 0.01 ? 'Correct' : 'ERROR', `${(f.audit.checks + extra.audit.checks).toLocaleString('en-US')} balance checks`, worst < 0.01],
  ];
  const el = $('agents');
  if (!el.children.length) el.append(...list.map(([n]) => h('li', {}, h('b', {}, n), h('span', { class: 'big' }), h('span', { class: 'dim' }))));
  list.forEach(([n, big, sub, sig], i) => {
    const li = el.children[i]; li.children[1].textContent = big; li.children[2].textContent = sub;
    if (n !== 'Scanner') li.classList.toggle('hot', hot[n] !== undefined && hot[n] !== sig); hot[n] = sig;
  });
  clearTimeout(hot.off); hot.off = setTimeout(() => { for (const li of el.children) li.classList.remove('hot'); }, 700);
}

function positions() {
  const rows = DESK_IDS.flatMap(id => Object.values(desk(id).pos).map(p => ({ id, p, pnl: valueOf(p, priceOf(p.coin)) - p.cost }))).sort((a, b) => b.pnl - a.pnl);
  $('open').replaceChildren(...(rows.length ? rows.map(({ id, p, pnl }) => h('button', { class: 'item', onclick: () => inspect(id, p.coin, p.t) },
    key(id), h('b', {}, `${p.coin} `, h('span', { class: 'dim' }, DESKS[id].name)), h('span', { class: `num ${tone(pnl)}` }, `${signed(pnl)} (${pct(pnl / p.cost)})`),
    h('span', { class: 'why' }, `${p.side === -1 ? 'Shorted' : 'Bought'} at ${short(p.entry)}, now ${short(priceOf(p.coin))}, stop ${short(p.stop)}`))) : [h('p', { class: 'empty' }, 'Everything is in cash. That is a decision too.')]));
}

let journalKey = '';
function journal() {
  const all = J(), k = [run, all.length, filter, shown].join(); if (k === journalKey) return; journalKey = k;
  const list = all.filter(x => !filter || x.act === filter), view = list.slice(-shown).reverse();
  $('journal').replaceChildren(...view.map(x => h('button', { class: 'item', onclick: () => inspect(x.desk, x.coin, x.t) },
    key(x.desk), h('b', {}, `${WORD(x)} ${x.coin} `, h('span', { class: 'dim' }, DESKS[x.desk].name)),
    x.act === 'SELL' ? h('span', { class: `num ${tone(x.pnl)}` }, signed(x.pnl)) : h('span', { class: 'num' }, x.dollars ? money(x.dollars) : ''),
    h('span', { class: 'why' }, h('time', {}, when(x.t)), ` · ${x.why}`))),
  ...(view.length ? [] : [h('p', { class: 'empty' }, 'Nothing here yet.')]), ...(list.length > shown ? [h('button', { class: 'more', onclick: () => { shown += 60; journal(); } }, 'Show more')] : []));
}

function guardTable(blocks) {
  const rows = Object.entries(blocks).sort((a, b) => b[1].n - a[1].n);
  if (!rows.length) return h('p', { class: 'empty' }, 'Nothing blocked yet.');
  return h('div', { class: 'scroll' }, h('table', {}, h('tr', {}, ...['Reason', 'Blocked', 'Right', 'Saved'].map(x => h('th', {}, x))),
    ...rows.map(([k, b]) => h('tr', {}, h('td', {}, k[0].toUpperCase() + k.slice(1)), h('td', {}, String(b.n)), h('td', {}, b.done ? `${Math.round(b.right / b.done * 100)}%` : '–'),
      h('td', { class: tone(-b.r) }, b.done ? `${b.r <= 0 ? '+' : '−'}${Math.abs(b.r).toFixed(1)}R` : 'waiting')))));
}
function guard() { $('guard').replaceChildren(guardTable(blocks()), h('p', { class: 'dim' }, '1R is the amount one trade risks, about 1% of a desk. Minus means the block cost money.')); }

// ---------- line chart ----------
const NAMES = { ...Object.fromEntries(DESK_IDS.map(id => [id, DESKS[id].name])), btc: 'BTC', basket: 'All 15 coins' };
function series() {
  const B = floor.bench.curve, step = Math.max(1, Math.floor(B.length / 400)), end = B.at(-1)[0];
  const pick = a => a.filter(x => ((end - x[0]) / HOUR) % step === 0); // the same hours for every desk, also one that started later
  const out = DESK_IDS.filter(id => desk(id).curve.length).map(id => ({ id, pts: pick(desk(id).curve).map(x => [x[0], x[1] / RULES.startCash - 1]) }));
  out.push({ id: 'btc', pts: pick(B).map(x => [x[0], x[1] / RULES.startCash - 1]) });
  if (mode === 'live' && live.BTC) { for (const o of out) o.pts.push([now(), o.id === 'btc' ? live.BTC / floor.bench.btc - 1 : worth(desk(o.id)) / RULES.startCash - 1]); }
  return out;
}
function niceStep(x) { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 5, 10].find(k => k * p >= x) * p; }
function lines(box, all) {
  if (!all.length || all[0].pts.length < 2) { box.replaceChildren(h('p', { class: 'empty' }, 'The lines start with the first trading hours.')); return; }
  const W = Math.max(280, box.clientWidth), H = 270, L = 46, R = 8, T = 10, B = 24;
  const ys = all.flatMap(o => o.pts.map(p => p[1])), ts = all[0].pts.map(p => p[0]);
  let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys); const st = niceStep(Math.max(0.004, hi - lo) / 5); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (hi === lo) hi += st;
  const X = t => L + (t - ts[0]) / (ts.at(-1) - ts[0]) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': all.map(o => `${NAMES[o.id]} ${pct(o.pts.at(-1)[1])}`).join(', ') });
  const text = (x, y, a, v) => { const e = s('text', { x, y, 'text-anchor': a, fill: 'var(--mute)', 'font-size': 12 }); e.textContent = v; svg.append(e); };
  for (let i = 0; i <= Math.round((hi - lo) / st); i++) { const v = lo + i * st; svg.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: Math.abs(v) < 1e-9 ? '#4a515c' : '#262b33' })); text(L - 8, Y(v) + 4, 'end', `${v > 1e-9 ? '+' : v < -1e-9 ? '−' : ''}${+(Math.abs(v) * 100).toFixed(1)}%`); }
  const short_ = t => new Date(t).toLocaleDateString('en-GB', ts.at(-1) - ts[0] > 300 * DAY ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  text(L, H - 6, 'start', short_(ts[0])); text(W - R, H - 6, 'end', short_(ts.at(-1)));
  for (const o of [...all].reverse()) svg.append(s('path', { d: 'M' + o.pts.map(p => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L'), fill: 'none', stroke: `var(--${o.id === 'basket' ? 'btc' : o.id})`, 'stroke-width': 2, 'stroke-linejoin': 'round', ...(o.id === 'btc' ? { 'stroke-dasharray': '5 4' } : {}) }));
  const cross = s('line', { y1: T, y2: H - B, stroke: '#a0a7b2', visibility: 'hidden' }); svg.append(cross);
  const hide = () => { cross.setAttribute('visibility', 'hidden'); $('tip').hidden = true; };
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), t = ts[0] + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (ts.at(-1) - ts[0]);
    let i = 0; while (i < ts.length - 1 && Math.abs(ts[i + 1] - t) <= Math.abs(ts[i] - t)) i++;
    cross.setAttribute('x1', X(ts[i])); cross.setAttribute('x2', X(ts[i])); cross.setAttribute('visibility', 'visible');
    const tip = $('tip'); tip.hidden = false; tip.replaceChildren(h('div', {}, date(ts[i])), ...all.map(o => [o, o.pts[i - ts.length + o.pts.length]?.[1]]).filter(x => x[1] !== undefined).sort((a, b) => b[1] - a[1]).map(([o, v]) => h('div', {}, key(o.id), NAMES[o.id], h('b', {}, pct(v)))));
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 12) + 'px';
  };
  svg.onpointerleave = hide; svg.onpointercancel = hide;
  box.replaceChildren(h('div', { class: 'legend' }, ...all.map(o => h('span', {}, key(o.id), NAMES[o.id]))), svg);
}

// ---------- one trade, on the candles ----------
function inspect(who, coin, t) {
  const f = who === 'breakout' ? extra : floor, d = desk(who), tr = d.trades.find(x => x.coin === coin && (x.t0 === t - HOUR || x.t0 === t || x.t1 === t)), pos = d.pos[coin], isPos = pos && (pos.t === t || pos.t === t - HOUR);
  const log = f.journal.filter(x => x.desk === who && x.coin === coin), entry = log.find(x => x.t === t) || log.find(x => x.t === t + HOUR);
  const buy = tr ? log.find(x => x.act === 'BUY' && x.t === tr.t0 + HOUR) : isPos ? log.findLast(x => x.act === 'BUY') : null, sell = tr ? log.find(x => x.act === 'SELL' && x.t === tr.t1) : null;
  const t0 = tr ? tr.t0 : isPos ? pos.t : t - HOUR, t1 = tr ? tr.t1 : f.now, pad = Math.max(36 * HOUR, (t1 - t0) * 0.35);
  const ghost = entry?.act === 'BLOCKED' ? f.ghostDone.find(g => g.desk === who && g.coin === coin && g.t === t) : null;
  const rows = DATA[coin].filter(k => k[0] >= t0 - pad && k[0] <= Math.min(f.time, (entry?.act === 'BLOCKED' ? t0 + 5 * DAY : t1 + pad)));
  const down = (tr || (isPos ? pos : null))?.side === -1, names = down ? ['Shorted', 'Closed'] : ['Bought', 'Sold'];
  const fact = (a, b, c) => h('div', {}, h('span', {}, a), h('b', { class: c }, b));
  const facts = tr ? [fact(names[0], short(tr.entry)), fact(names[1], short(tr.exit)), fact('Result', signed(tr.pnl), tone(tr.pnl)), fact('In units of risk', `${tr.r >= 0 ? '+' : '−'}${Math.abs(tr.r).toFixed(1)}R`)]
    : isPos ? [fact(names[0], short(pos.entry)), fact('Now', short(priceOf(coin))), fact('Stop', short(pos.stop)), ...(pos.target ? [fact('Target', short(pos.target))] : [])]
      : ghost ? [fact('If it had gone ahead', `${ghost.r >= 0 ? '+' : '−'}${Math.abs(ghost.r).toFixed(1)}R`), fact('So the block was', ghost.r <= 0 ? 'right' : 'wrong', ghost.r <= 0 ? 'up' : 'down')] : [fact('Outcome', 'Still being followed')];
  const head = buy || entry;
  $('tradeBody').replaceChildren(h('h2', {}, `${coin} · ${DESKS[who].name} desk`), h('div', { class: 'facts' }, ...facts),
    candles(rows, { names, buy: tr ? [tr.t0, tr.entry] : isPos ? [pos.t, pos.entry] : null, sell: tr ? [tr.t1 - HOUR, tr.exit] : null, stop: isPos ? pos.stop : buy?.stop, target: isPos ? pos.target : buy?.target, mark: entry?.act === 'BLOCKED' ? t - HOUR : null }),
    ...(head ? [h('p', { class: 'dim', style: 'margin-top:12px' }, `${when(head.t)} · ${head.why}`)] : []), ...(sell ? [h('p', { class: 'dim' }, `${when(sell.t)} · ${sell.why}`)] : []));
  $('trade').showModal();
}
function candles(rows, m) {
  const max = 90, n = Math.max(1, Math.ceil(rows.length / max)), C = [];
  for (let i = 0; i < rows.length; i += n) { const g = rows.slice(i, i + n); C.push([g[0][0], g[0][1], Math.max(...g.map(k => k[2])), Math.min(...g.map(k => k[3])), g.at(-1)[4]]); }
  const W = Math.min(660, Math.max(260, innerWidth - 66)), H = W < 500 ? 240 : 300, R = 76, all = [...C.flatMap(k => [k[2], k[3]]), m.stop, m.target].filter(Boolean), lo = Math.min(...all), hi = Math.max(...all), w = (W - R) / C.length;
  const Y = v => 10 + (hi - v) / (hi - lo || 1) * (H - 20), at = t => C.findLastIndex(k => k[0] <= t);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Price candles around this trade' });
  C.forEach((k, i) => { const x = i * w + w / 2, col = k[4] >= k[1] ? 'var(--up)' : 'var(--down)'; svg.append(s('line', { x1: x, x2: x, y1: Y(k[2]), y2: Y(k[3]), stroke: col }), s('rect', { x: x - w * 0.32, width: Math.max(1, w * 0.64), y: Y(Math.max(k[1], k[4])), height: Math.max(1, Math.abs(Y(k[1]) - Y(k[4]))), fill: col })); });
  const used = [];
  const level = (v, name, dash) => { if (!v) return; let y = Y(v); svg.append(s('line', { x1: 0, x2: W - R, y1: y, y2: y, stroke: '#eceef1', 'stroke-opacity': 0.55, ...(dash ? { 'stroke-dasharray': '5 5' } : {}) })); while (used.some(u => Math.abs(u - y) < 15)) y += 15; used.push(y); const e = s('text', { x: W - R + 6, y: y + 4, fill: 'var(--ink)', 'font-size': 13 }); e.textContent = name; svg.append(e); };
  level(m.target, 'Target', 1); level(m.buy?.[1], m.names[0]); level(m.sell?.[1], m.names[1]); level(m.stop, m.sell ? 'First stop' : 'Stop', 1);
  for (const p of [m.buy, m.sell]) if (p && at(p[0]) >= 0) svg.append(s('circle', { cx: at(p[0]) * w + w / 2, cy: Y(p[1]), r: 6, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2 }));
  if (m.mark && at(m.mark) >= 0) { const x = at(m.mark) * w + w / 2; svg.append(s('line', { x1: x, x2: x, y1: 0, y2: H, stroke: '#eceef1', 'stroke-dasharray': '3 4' })); const e = s('text', { x: x + 6, y: 14, fill: 'var(--ink)', 'font-size': 13 }); e.textContent = 'Blocked here'; svg.append(e); }
  return h('div', { class: 'chart' }, svg);
}

// ---------- exam ----------
let examDone = false;
async function exam() {
  if (examDone) return;
  const [R, X] = await Promise.all(['results.json', 'results-breakout.json'].map(async f => (await fetch(f)).json())); examDone = true;
  for (const k in R.periods) { R.periods[k].desks.breakout = X.periods[k].desk; R.periods[k].curves.breakout = X.periods[k].curve; R.periods[k].flips = X.periods[k].coinflips;
    for (const [b, v] of Object.entries(X.periods[k].blocks)) { const o = R.periods[k].blocks[b] ||= { n: 0, done: 0, right: 0, r: 0 }; for (const f in o) o[f] += v[f]; } }
  const show = (p, title, sub) => {
    const box = h('div', { class: 'chart' }), row = (id, name, d, extra) => h('tr', {}, h('td', {}, key(id), name), h('td', { class: tone(d.ret) }, pct(d.ret)), h('td', {}, extra && id !== 'monkey' ? `${Math.round(d.beats * 100)}%` : '–'), h('td', {}, pct(d.maxDD)), h('td', {}, extra ? String(d.trades) : '–'), h('td', {}, extra ? `${Math.round(d.winRate * 100)}%` : '–'));
    const card = h('section', { class: 'card' }, h('h2', {}, title), h('p', { class: 'sub' }, sub), box, h('div', { class: 'scroll' }, h('table', {}, h('tr', {}, ...['Desk', 'Result', 'Beats dice', 'Worst dip', 'Trades', 'Won'].map(x => h('th', {}, x))),
      ...DESK_IDS.map(id => row(id, DESKS[id].name, p.desks[id], true)), row('btc', 'Holding BTC', p.btc), row('btc', 'All 15 coins', p.basket))),
    h('p', { class: 'dim', style: 'margin-top:10px' }, `200 monkeys with different dice: the middle one made ${pct(p.monkeys.p50)}, and 9 in 10 landed between ${pct(p.monkeys.p5)} and ${pct(p.monkeys.p95)}. Breakout also shorts, so it is compared with 200 desks that flip a coin for up or down: the middle one made ${pct(p.flips.p50)}.`));
    return [card, () => lines(box, [...DESK_IDS, 'btc'].map(id => ({ id, pts: p.curves.t.map((t, i) => [t, p.curves[id][i] / RULES.startCash - 1]) })))];
  };
  const { exam: E, tuning: T } = R.periods, a = show(E, 'The exam: 2025 and 2026', 'Run after the settings were fixed. This is the fair score.'), b = show(T, 'Tuning: 2023 and 2024', 'The first four desks got their settings from these prices, so this score is too kind.');
  $('exam').replaceChildren(h('p', { class: 'lead' }, `In two years in which BTC fell ${Math.abs(E.btc.ret * 100).toFixed(0)}%, Trend made ${pct(E.desks.trend.ret)}, Leaders ${pct(E.desks.leaders.ret)}, Memory ${pct(E.desks.memory.ret)} and Breakout ${pct(E.desks.breakout.ret)}. Memory and Breakout failed.`),
    h('p', { class: 'note' }, 'Trend and Leaders did well mostly by waiting in cash while the market fell. In the rising years of 2023 and 2024, simply holding BTC beat every desk by far.'),
    h('p', { class: 'note' }, `Breakout came from a trading video. It did well in 2023 and 2024, but in the exam it beat only ${Math.round(E.desks.breakout.beats * 100)}% of the coin-flip desks, so it was no better than guessing. Its bets on falling prices lost money too, in a falling market. It runs live to see if that changes.`),
    a[0], h('section', { class: 'card' }, h('h2', {}, 'Was the Guard right in the exam?'), h('p', { class: 'sub' }, 'Blocking buys in a falling market helped. Blocking price spikes cost money.'), guardTable(E.blocks)), b[0]);
  a[1](); b[1]();
}

// ---------- buttons ----------
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
  for (const x of document.querySelectorAll('[data-tab]')) { x.setAttribute('aria-pressed', x === b); $(x.dataset.tab).hidden = x !== b; }
  if (b.dataset.tab === 'exam') exam(); else if (b.dataset.tab === 'floor' && ready) render();
};
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => start(b.dataset.mode);
for (const b of document.querySelectorAll('[data-f]')) b.onclick = () => { filter = b.dataset.f; shown = 40; for (const x of document.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', x === b); if (ready) journal(); };
$('pause').onclick = () => { if (playing) stop(); else if (queue.length) play(); else start(mode); };
$('speed').onclick = () => { speed = (speed + 1) % SPEEDS.length; $('speed').textContent = `Speed ${SPEEDS[speed][0]}`; };
$('skip').onclick = () => { if (!ready) return; stop(); while (next()); render(); };
$('trade').onclick = e => { if (e.target === $('trade')) $('trade').close(); };
start('live');
