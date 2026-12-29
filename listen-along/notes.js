// Turns sound into measurements and forgets the sound itself.
// The numbers kept are described in README.md; .claude/skills/ears reads them.
'use strict';

const HOP = 512, BANDS = 48, LOW_HZ = 40, HIGH_HZ = 11000;
const FAST = 2048, SLOW = 16384, PEAK = 2;

const toByte = db => Math.max(0, Math.min(255, Math.round((db + 100) * 2.4)));  // -100…+6 dB
const powerDb = p => 10 * Math.log10(p + 1e-12);

class FFT {
  constructor(n) {
    this.n = n; this.re = new Float32Array(n); this.im = new Float32Array(n);
    this.cos = new Float32Array(n / 2); this.sin = new Float32Array(n / 2);
    this.window = new Float32Array(n); this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      this.window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
      let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = Math.sin(2 * Math.PI * i / n); }
    this.power = new Float32Array(n / 2);
  }
  run(ring, end) {  // the last n samples of a ring buffer, ending at `end`
    const { n, re, im, cos, sin, rev, window: w } = this, size = ring.length;
    for (let i = 0; i < n; i++) { re[rev[i]] = ring[(end - n + i + size) % size] * w[i]; im[i] = 0; }
    for (let len = 2; len <= n; len *= 2) {
      const half = len / 2, step = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half, x = re[b] * cos[k] + im[b] * sin[k], y = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
    const scale = 1 / (n * n * 0.09375);  // so that power adds up to the mean square of the sound
    for (let i = 0; i < n / 2; i++) this.power[i] = (re[i] * re[i] + im[i] * im[i]) * scale;
    return this.power;
  }
}

class Bytes {
  constructor() { this.data = new Uint8Array(1 << 16); this.length = 0; }
  push(v) {
    if (this.length === this.data.length) { const d = new Uint8Array(this.length * 2); d.set(this.data); this.data = d; }
    this.data[this.length++] = v;
  }
  done() { return this.data.subarray(0, this.length); }
}

class Notes {
  constructor(rate) {
    this.rate = rate;
    this.slowEvery = Math.round(rate / 5 / HOP);  // about five full rows a second
    this.ring = new Float32Array(SLOW * 2); this.at = 0; this.count = 0; this.hops = 0;
    this.fast = new FFT(FAST); this.slow = new FFT(SLOW);
    this.low = new Bytes(); this.onset = new Bytes(); this.rows = new Bytes();
    this.before = null; this.lastRow = null;
    this.filters = [this.filter('high', 35), this.filter('high', 35), this.filter('low', 120), this.filter('low', 120)];
    this.lowRing = new Float32Array(FAST); this.lowSum = 0;
    this.edges = Float32Array.from({ length: BANDS + 1 }, (_, i) => LOW_HZ * (HIGH_HZ / LOW_HZ) ** (i / BANDS));
  }
  filter(kind, hz) {
    const w = 2 * Math.PI * hz / this.rate, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, d = 1 + a;
    const b = kind === 'low' ? [(1 - c) / 2, 1 - c] : [(1 + c) / 2, -(1 + c)];
    return { b0: b[0] / d, b1: b[1] / d, a1: -2 * c / d, a2: (1 - a) / d, x1: 0, x2: 0, y1: 0, y2: 0 };
  }
  add(block) {
    for (const x of block) {
      let v = x;
      for (const f of this.filters) {
        const y = f.b0 * v + f.b1 * f.x1 + f.b0 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
        f.x2 = f.x1; f.x1 = v; f.y2 = f.y1; f.y1 = y; v = y;
      }
      const k = this.count % FAST;
      this.lowSum += v * v - this.lowRing[k]; this.lowRing[k] = v * v;
      this.ring[this.at] = x; this.at = (this.at + 1) % this.ring.length; this.count++;
      if (this.count % HOP === 0) this.hop();
    }
  }
  hop() {
    this.low.push(toByte(powerDb(Math.max(this.lowSum, 0) / FAST)));
    // Onset: how much louder each band got since the previous hop.
    const p = this.fast.run(this.ring, this.at), bin = this.rate / FAST, now = new Float32Array(32);
    for (let i = 0; i < 32; i++) {
      const lo = Math.max(1, Math.floor(60 * 2 ** (i / 4.3) / bin)), hi = Math.max(lo + 1, Math.floor(60 * 2 ** ((i + 1) / 4.3) / bin));
      let sum = 0; for (let j = lo; j < hi && j < p.length; j++) sum += p[j];
      now[i] = Math.max(powerDb(sum), -85);
    }
    let rise = 0;
    if (this.before) for (let i = 0; i < 32; i++) rise += Math.max(0, now[i] - this.before[i]);
    this.before = now;
    this.onset.push(Math.min(255, Math.round(rise / 32 * 12)));
    if (++this.hops % this.slowEvery === 0) this.row();
  }
  row() {
    const p = this.slow.run(this.ring, this.at), bin = this.rate / SLOW, row = new Uint8Array(BANDS + 15);
    for (let i = 0; i < BANDS; i++) {
      const lo = Math.round(this.edges[i] / bin), hi = Math.max(lo + 1, Math.round(this.edges[i + 1] / bin));
      let sum = 0; for (let j = lo; j < hi && j < p.length; j++) sum += p[j];
      row[i] = toByte(powerDb(sum));
    }
    // Notes: only peaks that stand clearly above what surrounds them count, so noise and drums weigh little.
    const notes = new Float32Array(12), near = 24, first = Math.ceil(125 / bin);
    let around = 0; for (let j = first - near; j <= first + near; j++) around += p[j];
    for (let j = first; j < 2100 / bin; around += p[j + near + 1] - p[j - near], j++) {
      if (p[j] <= p[j - 1] || p[j] < p[j + 1] || p[j] < PEAK * around / (2 * near + 1)) continue;
      const a = Math.log(p[j - 1] + 1e-20), b = Math.log(p[j] + 1e-20), c = Math.log(p[j + 1] + 1e-20);
      const hz = (j + 0.5 * (a - c) / (a - 2 * b + c || 1)) * bin, pitch = 69 + 12 * Math.log2(hz / 440);
      notes[((Math.round(pitch) % 12) + 12) % 12] += Math.sqrt(p[j]);
    }
    const top = Math.max(...notes, 1e-9);
    for (let i = 0; i < 12; i++) row[BANDS + i] = Math.round(255 * notes[i] / top);
    const add = (lo, hi) => { let s = 0; for (let j = Math.ceil(lo / bin); j < hi / bin && j < p.length; j++) s += p[j]; return toByte(powerDb(s)); };
    row[BANDS + 12] = add(35, 120); row[BANDS + 13] = add(35, 20000); row[BANDS + 14] = add(2500, 20000);
    for (const v of row) this.rows.push(v);
    this.lastRow = row;
  }
  get seconds() { return this.count / this.rate; }
  async file(song) {
    const parts = [this.low.done(), this.onset.done(), this.rows.done()];
    let data = new Uint8Array(await new Blob(parts).arrayBuffer()), packed = 'none';
    if (globalThis.CompressionStream) {
      data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
      packed = 'gzip';
    }
    let text = ''; for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
    const head = { song, seconds: +this.seconds.toFixed(2), rate: this.rate, hop: HOP, slow_every: this.slowEvery, bands: BANDS,
      low_hz: LOW_HZ, high_hz: HIGH_HZ, sizes: parts.map(x => x.length), packed };
    return `LISTEN-ALONG 1\n${JSON.stringify(head)}\n${btoa(text)}\n`;
  }
}

if (typeof module !== 'undefined') module.exports = { Notes };
