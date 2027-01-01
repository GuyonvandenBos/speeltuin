'use strict';
// Leest de .scs-archieven van het spel (HashFS v2). Opent ze altijd alleen-lezen.
const fs = require('fs'), zlib = require('zlib'), { cityhash } = require('./cityhash');

class Archief {
  constructor(bestand) {
    this.fd = fs.openSync(bestand, 'r');
    try {
      const h = this.lees(0, 64);
      if (h.toString('latin1', 0, 4) !== 'SCS#' || h.readUInt16LE(4) !== 2) throw new Error('geen HashFS v2: ' + bestand);
      this.index = zlib.inflateSync(this.lees(Number(h.readBigUInt64LE(28)), h.readUInt32LE(16)));
      this.meta = null;
      this.metaPlek = [Number(h.readBigUInt64LE(36)), h.readUInt32LE(24)];
    } catch (e) { fs.closeSync(this.fd); throw e; }
  }
  lees(plek, n) {
    const b = Buffer.alloc(n), k = fs.readSync(this.fd, b, 0, n, plek);
    return k === n ? b : b.subarray(0, k);
  }
  heeft(pad) {
    return this.plekVan(pad) >= 0;
  }
  plekVan(pad) {
    if (!this.opNaam) { this.opNaam = new Map(); for (let i = 0; i < this.index.length; i += 16) this.opNaam.set(this.index.readBigUInt64LE(i), i); }
    return this.opNaam.get(cityhash(pad.replace(/^\//, ''))) ?? -1;
  }
  // Waar een gewoon bestand staat, of null voor mappen en plaatjes.
  blok(i) {
    this.meta ??= zlib.inflateSync(this.lees(...this.metaPlek));
    const M = this.meta, w = M.readUInt32LE(this.index.readUInt32LE(i + 8) * 4);
    if (w >>> 24 !== 128) return null;
    const x = (w & 0xffffff) * 4, s = M.readUInt32LE(x);
    return { n: s & 0xfffffff, ingepakt: s >>> 28, groot: M.readUInt32LE(x + 4) & 0xfffffff, plek: M.readUInt32LE(x + 12) * 16 };
  }
  // Een bestand op naam, of null als het er niet in zit.
  pak(pad) {
    const i = this.plekVan(pad), b = i < 0 ? null : this.blok(i);
    if (!b) return null;
    const d = this.lees(b.plek, b.n); return b.ingepakt ? zlib.inflateSync(d) : d;
  }
  // Loopt langs alle gewone bestanden. `kop(buffer)` krijgt het begin; pas als dat true geeft, wordt alles uitgepakt.
  *bestanden(kop, max = Infinity) {
    for (let i = 0; i < this.index.length; i += 16) {
      const blok = this.blok(i); if (!blok) continue;
      const { n, ingepakt, groot, plek } = blok;
      if (groot < 20 || groot > max) continue;
      try {
        if (kop) {
          // Ruim genoeg: de tabellen van een ingepakt bestand nemen zelf al honderden bytes in voordat er inhoud komt.
          let k = this.lees(plek, Math.min(n, 2048));
          if (ingepakt) k = zlib.inflateSync(k, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
          if (!kop(k)) continue;
        }
        const b = this.lees(plek, n);
        yield ingepakt ? zlib.inflateSync(b) : b;
      } catch (e) { if (!String(e.code).startsWith('Z_')) throw e; }
    }
  }
  sluit() { fs.closeSync(this.fd); }
}
module.exports = { Archief };
