'use strict';
// Leest en tekent de kaart. De telefoon en de kaart op de pc gebruiken dit allebei.
const TEKENKLEUR = { weg: ['#ff6a5c', '#6f8299', '#3ddc97'], vlak: [['#4b3034', '#633d40'], ['#2a3747', '#3a4a5e'], ['#1f4a3c', '#2c6350']] };
class Tekening {
  constructor(b, vak = 1500) { // b: Uint8Array, uitgepakt
    const d = new DataView(b.buffer, b.byteOffset), ml = d.getUint32(0, true), m = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + ml))), op = v => v + (4 - v % 4) % 4; let o = 4 + op(ml);
    const neem = (T, n) => { const a = new T(b.buffer, b.byteOffset + o, n); o += op(a.byteLength); return a; };
    this.n = m.n; this.steden = m.steden; this.vak = vak; this.xz = Int32Array.from(neem(Int32Array, m.n * 2)); for (let i = 2; i < m.n * 2; i++) this.xz[i] += this.xz[i - 2];
    this.pt = neem(Int16Array, m.punten); const aantal = neem(Uint16Array, m.n); this.kop = neem(Uint8Array, m.halen * 2); this.weg = neem(Uint8Array, m.n);
    this.h0 = new Uint32Array(m.n + 1); this.p0 = new Uint32Array(m.n + 1); for (let i = 0, h = 0, p = 0; i < m.n; i++) { for (let k = 0; k < aantal[i]; k++, h++) p += this.kop[h * 2 + 1] * 2; this.h0[i + 1] = h; this.p0[i + 1] = p; }
    this.vakken = new Map(); for (let i = 0; i < m.n; i++) { const k = this.sleutel(i); let v = this.vakken.get(k); if (!v) this.vakken.set(k, v = { l: [] }); v.l.push(i); }
    this.status = new Uint8Array(m.n);
  }
  x(i) { return this.xz[i * 2] / 2; }
  z(i) { return this.xz[i * 2 + 1] / 2; }
  sleutel(i) { return Math.floor(this.x(i) / this.vak) + ',' + Math.floor(this.z(i) / this.vak); }
  zetAlles(s) { this.status = s; for (const v of this.vakken.values()) v.fijn = v.grof = null; }
  zet(i, s) { if (this.status[i] === s) return; this.status[i] = s; const v = this.vakken.get(this.sleutel(i)); if (v) v.fijn = v.grof = null; }
  paden(v, grof) { // per status: lijnen in vier breedtes, en vlakken
    const r = [0, 1, 2].map(() => ({ weg: [0, 1, 2, 3].map(() => null), vlak: [null, null] })), pad = (o, k) => o[k] ??= new Path2D();
    for (const i of v.l) {
      if (grof && !this.weg[i]) continue; const s = r[this.status[i]]; let p = this.p0[i], x = this.xz[i * 2], z = this.xz[i * 2 + 1];
      for (let h = this.h0[i]; h < this.h0[i + 1]; h++) {
        const t = this.kop[h * 2] << 24 >> 24, m = this.kop[h * 2 + 1]; if (grof && t < 0) { for (let k = 0; k < m; k++) { x += this.pt[p++]; z += this.pt[p++]; } x = this.xz[i * 2]; z = this.xz[i * 2 + 1]; continue; }
        const q = t > 0 ? pad(s.weg, t < 2 ? 0 : t < 3 ? 1 : t < 5 ? 2 : 3) : pad(s.vlak, t === -2 ? 1 : 0);
        for (let k = 0; k < m; k++) { x += this.pt[p++]; z += this.pt[p++]; if (!k) q.moveTo(x / 2, z / 2); else if (!grof || k === m - 1) q.lineTo(x / 2, z / 2); }
        if (t < 0) q.closePath(); x = this.xz[i * 2]; z = this.xz[i * 2 + 1];
      }
    }
    return r;
  }
  // ctx staat al in spelcoördinaten; S is pixels per meter. `welke`: volgorde van statussen.
  teken(ctx, S, [x0, z0, x1, z1], dik, welke = [1, 0, 2]) {
    const grof = S < .03, zien = [], V = this.vak; ctx.lineCap = ctx.lineJoin = 'round';
    if ((x1 - x0) * (z1 - z0) / V / V > this.vakken.size) { for (const [k, v] of this.vakken) { const [i, j] = k.split(',').map(Number); if ((i + 2) * V > x0 && (i - 1) * V < x1 && (j + 2) * V > z0 && (j - 1) * V < z1) zien.push(v); } }
    else for (let i = Math.floor(x0 / V) - 1; i <= x1 / V + 1; i++) for (let j = Math.floor(z0 / V) - 1; j <= z1 / V + 1; j++) { const v = this.vakken.get(i + ',' + j); if (v) zien.push(v); }
    const P = zien.map(v => grof ? v.grof ??= this.paden(v, true) : v.fijn ??= this.paden(v, false));
    if (!grof) for (const laag of [0, 1]) for (const q of welke) { ctx.fillStyle = TEKENKLEUR.vlak[q][laag]; for (const p of P) if (p[q].vlak[laag]) ctx.fill(p[q].vlak[laag]); }
    for (const q of welke) { ctx.strokeStyle = TEKENKLEUR.weg[q]; [[5.5, .62], [9, .85], [16, 1.1], [25, 1.35]].forEach(([m, f], b) => { ctx.lineWidth = Math.max(m, dik * (grof ? 1 : f) / S); for (const p of P) if (p[q].weg[b]) ctx.stroke(p[q].weg[b]); }); }
  }
}
