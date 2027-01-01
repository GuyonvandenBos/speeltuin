'use strict';
// Leest de .scs-archieven van het spel (HashFS v2). Opent ze altijd alleen-lezen.
const fs = require('fs'), zlib = require('zlib');

const M64 = (1n << 64n) - 1n, MUL = 0x9ddfea08eb382d69n;
function hash16(lo, hi) {
  let a = ((lo ^ hi) * MUL) & M64; a ^= a >> 47n;
  let b = ((hi ^ a) * MUL) & M64; b ^= b >> 47n;
  return (b * MUL) & M64;
}
// CityHash64, alleen voor paden van 4 tot en met 16 tekens; meer is hier niet nodig.
function hashPad(pad) {
  const b = Buffer.from(pad), n = b.length, N = BigInt(n);
  if (n < 4 || n > 16) throw new Error('hashPad kan alleen paden van 4 tot 16 tekens aan');
  if (n <= 8) return hash16(N + (BigInt(b.readUInt32LE(0)) << 3n), BigInt(b.readUInt32LE(n - 4)));
  const a = b.readBigUInt64LE(0), e = b.readBigUInt64LE(n - 8), w = (e + N) & M64;
  return hash16(a, ((w >> N) | (w << (64n - N))) & M64) ^ e;
}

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
    const h = hashPad(pad);
    for (let i = 0; i < this.index.length; i += 16) if (this.index.readBigUInt64LE(i) === h) return true;
    return false;
  }
  // Loopt langs alle gewone bestanden. `kop(buffer)` krijgt het begin; pas als dat true geeft, wordt alles uitgepakt.
  *bestanden(kop, max = Infinity) {
    this.meta ??= zlib.inflateSync(this.lees(...this.metaPlek));
    const M = this.meta;
    for (let i = 0; i < this.index.length; i += 16) {
      const w = M.readUInt32LE(this.index.readUInt32LE(i + 8) * 4);
      if (w >>> 24 !== 128) continue;
      const x = (w & 0xffffff) * 4, s = M.readUInt32LE(x), n = s & 0xfffffff, ingepakt = s >>> 28;
      const groot = M.readUInt32LE(x + 4) & 0xfffffff, plek = M.readUInt32LE(x + 12) * 16;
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
module.exports = { Archief, hashPad };
