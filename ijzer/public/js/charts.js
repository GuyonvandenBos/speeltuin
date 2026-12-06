// Kleine SVG-grafieken zonder bibliotheek: een lijn (verloop per oefening) en staven (per week).
// Eén reeks per grafiek, dus geen legenda: de titel boven de grafiek zegt wat je ziet.
// Tik of beweeg over de grafiek voor de precieze waarde.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

const W = 340, H = 180, PL = 40, PR = 12, PT = 12, PB = 26;

// points: [{ x: label, y: number, tip: string }]
export function lineChart(points, { unit = '' } = {}) {
  if (points.length < 2) return '<p class="muted small">Nog te weinig data voor een grafiek. Na twee trainingen met deze oefening zie je hier je verloop.</p>';
  const ys = points.map((p) => p.y);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const sx = (i) => PL + (i / (points.length - 1)) * (W - PL - PR);
  const sy = (v) => PT + (1 - (v - y0) / (y1 - y0 || 1)) * (H - PT - PB);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  const grid = ticks.map((t) => `<line x1="${PL}" x2="${W - PR}" y1="${sy(t)}" y2="${sy(t)}" class="grid"/><text x="${PL - 6}" y="${sy(t) + 4}" class="axis" text-anchor="end">${t.toLocaleString('nl-NL')}</text>`).join('');
  const labelIdx = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const xl = labelIdx.map((i) => `<text x="${sx(i)}" y="${H - 6}" class="axis" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${esc(points[i].x)}</text>`).join('');
  const dots = points.length <= 30 ? points.map((p, i) => `<circle cx="${sx(i)}" cy="${sy(p.y)}" r="4" class="dot"/>`).join('') : '';
  const last = points[points.length - 1];
  const data = esc(JSON.stringify(points.map((p, i) => [sx(i), sy(p.y), p.tip])));
  return `<div class="chart" data-points="${data}" data-w="${W}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Verloop, laatste waarde ${esc(last.y)} ${esc(unit)}">
      ${grid}${xl}
      <path d="${path}" class="line"/>
      ${dots}
      <line class="cross" y1="${PT}" y2="${H - PB}" x1="-10" x2="-10"/>
      <circle class="hl" r="6" cx="-10" cy="-10"/>
      <rect x="${PL}" y="0" width="${W - PL - PR}" height="${H}" fill="transparent" class="hit"/>
    </svg>
    <div class="tip" hidden></div>
  </div>`;
}

// bars: [{ x: label, y: number, tip: string, hi: bool }]
export function barChart(bars, { goal = 0 } = {}) {
  const max = Math.max(goal, ...bars.map((b) => b.y), 1);
  const ticks = niceTicks(0, max, Math.min(4, Math.ceil(max)));
  const top = ticks[ticks.length - 1];
  const sy = (v) => PT + (1 - v / top) * (H - PT - PB);
  const slot = (W - PL - PR) / bars.length;
  const bw = Math.max(4, slot - 4);
  const grid = ticks.map((t) => `<line x1="${PL}" x2="${W - PR}" y1="${sy(t)}" y2="${sy(t)}" class="grid"/><text x="${PL - 6}" y="${sy(t) + 4}" class="axis" text-anchor="end">${t}</text>`).join('');
  const rects = bars.map((b, i) => {
    const x = PL + i * slot + (slot - bw) / 2;
    const h = Math.max(0, sy(0) - sy(b.y));
    if (!h) return `<rect x="${x}" y="${sy(0) - 2}" width="${bw}" height="2" class="bar empty"/>`;
    // Afgeronde bovenkant, platte voet op de basislijn.
    const r = Math.min(4, bw / 2, h);
    const y = sy(b.y);
    return `<path class="bar${b.hi ? ' cur' : ''}" d="M${x},${sy(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${sy(0)}Z"/>`;
  }).join('');
  const goalLine = goal ? `<line x1="${PL}" x2="${W - PR}" y1="${sy(goal)}" y2="${sy(goal)}" class="goal"/><text x="${W - PR}" y="${sy(goal) - 4}" class="axis" text-anchor="end">doel</text>` : '';
  const xl = bars.map((b, i) => (i % 3 === bars.length % 3 || i === bars.length - 1) ? `<text x="${PL + i * slot + slot / 2}" y="${H - 6}" class="axis" text-anchor="middle">${esc(b.x)}</text>` : '').join('');
  const data = esc(JSON.stringify(bars.map((b, i) => [PL + i * slot + slot / 2, sy(b.y), b.tip])));
  return `<div class="chart" data-points="${data}" data-w="${W}" data-bars="1">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trainingen per week">
      ${grid}${rects}${goalLine}${xl}
      <rect x="${PL}" y="0" width="${W - PL - PR}" height="${H}" fill="transparent" class="hit"/>
    </svg>
    <div class="tip" hidden></div>
  </div>`;
}

// Hover- en tik-gedrag voor alle grafieken (één keer koppelen).
export function bindCharts(root) {
  const move = (e) => {
    const chart = e.target.closest('.chart');
    if (!chart) return;
    const svg = chart.querySelector('svg');
    const pts = JSON.parse(chart.dataset.points);
    const rect = svg.getBoundingClientRect();
    const scale = rect.width / Number(chart.dataset.w);
    const x = (e.clientX - rect.left) / scale;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[best][0] - x)) best = i; });
    const [px, py, tip] = pts[best];
    const cross = svg.querySelector('.cross'), hl = svg.querySelector('.hl');
    if (cross) { cross.setAttribute('x1', px); cross.setAttribute('x2', px); }
    if (hl) { hl.setAttribute('cx', px); hl.setAttribute('cy', py); }
    svg.querySelectorAll('.bar').forEach((b, i) => b.classList.toggle('active', i === best));
    const el = chart.querySelector('.tip');
    el.textContent = tip;
    el.hidden = false;
    const left = Math.min(Math.max(px * scale, 60), rect.width - 60);
    el.style.left = left + 'px';
    el.style.top = Math.max(0, py * scale - 44) + 'px';
  };
  const leave = (e) => {
    const chart = e.target.closest('.chart');
    if (!chart) return;
    chart.querySelector('.tip').hidden = true;
    const cross = chart.querySelector('.cross'), hl = chart.querySelector('.hl');
    if (cross) { cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); }
    if (hl) hl.setAttribute('cx', -10);
    chart.querySelectorAll('.bar').forEach((b) => b.classList.remove('active'));
  };
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerdown', move);
  root.addEventListener('pointerout', (e) => { if (e.target.classList && e.target.classList.contains('hit')) leave(e); });
}
