'use strict';
// CityHash64 versie 1.0, zoals de archieven van het spel bestandsnamen opslaan.
// Omgezet uit CityHash van Google (Geoff Pike en Jyrki Alakuijala), MIT-licentie.
const M = (1n << 64n) - 1n, K0 = 0xc3a5c85c97cb3127n, K1 = 0xb492b66fbe98f273n, K2 = 0x9ae16a3b2f90404fn, K3 = 0xc949d7c7509e6557n, KM = 0x9ddfea08eb382d69n;
const rot = (v, n) => n ? ((v >> BigInt(n)) | (v << BigInt(64 - n))) & M : v, mix = v => v ^ (v >> 47n);
function h16(u, v) { const a = mix(((u ^ v) * KM) & M), b = mix(((v ^ a) * KM) & M); return (b * KM) & M; }
function zwak(w, x, y, z, a, b) {
  a = (a + w) & M; b = rot((b + a + z) & M, 21); const c = a;
  a = (a + x + y) & M; b = (b + rot(a, 44)) & M;
  return [(a + z) & M, (b + c) & M];
}
function cityhash(tekst) {
  const s = Buffer.from(tekst), n = s.length, L = BigInt(n), f = o => s.readBigUInt64LE(o), f32 = o => BigInt(s.readUInt32LE(o));
  if (n <= 16) {
    if (n > 8) { const a = f(0), b = f(n - 8); return h16(a, rot((b + L) & M, n)) ^ b; }
    if (n >= 4) return h16((L + (f32(0) << 3n)) & M, f32(n - 4));
    if (n > 0) { const y = BigInt(s[0] + (s[n >> 1] << 8)), z = BigInt(n + (s[n - 1] << 2)); return (mix(((y * K2) ^ (z * K3)) & M) * K2) & M; }
    return K2;
  }
  if (n <= 32) {
    const a = (f(0) * K1) & M, b = f(8), c = (f(n - 8) * K2) & M, d = (f(n - 16) * K0) & M;
    return h16((rot((a - b) & M, 43) + rot(c, 30) + d) & M, (a + rot(b ^ K3, 20) - c + L) & M);
  }
  if (n <= 64) {
    let z = f(24), a = (f(0) + (L + f(n - 16)) * K0) & M, b = rot((a + z) & M, 52), c = rot(a, 37);
    a = (a + f(8)) & M; c = (c + rot(a, 7)) & M; a = (a + f(16)) & M;
    const vf = (a + z) & M, vs = (b + rot(a, 31) + c) & M;
    a = (f(16) + f(n - 32)) & M; z = f(n - 8); b = rot((a + z) & M, 52); c = rot(a, 37);
    a = (a + f(n - 24)) & M; c = (c + rot(a, 7)) & M; a = (a + f(n - 16)) & M;
    const wf = (a + z) & M, ws = (b + rot(a, 31) + c) & M, r = mix(((vf + ws) * K2 + (wf + vs) * K0) & M);
    return (mix((r * K0 + vs) & M) * K2) & M;
  }
  const z32 = (o, a, b) => zwak(f(o), f(o + 8), f(o + 16), f(o + 24), a, b);
  // Boven de 64 tekens gebruikt het spel de latere versie (1.0.3), die hier anders rekent.
  let x = f(n - 40), y = (f(n - 16) + f(n - 56)) & M, z = h16((f(n - 48) + L) & M, f(n - 24)), v = z32(n - 64, L, z), w = z32(n - 32, (y + K1) & M, x), o = 0;
  x = (x * K1 + f(0)) & M;
  for (let rest = (n - 1) & ~63; rest; rest -= 64, o += 64) {
    x = (rot((x + y + v[0] + f(o + 8)) & M, 37) * K1) & M; y = (rot((y + v[1] + f(o + 48)) & M, 42) * K1) & M;
    x ^= w[1]; y = (y + v[0] + f(o + 40)) & M; z = (rot((z + w[0]) & M, 33) * K1) & M;
    v = z32(o, (v[1] * K1) & M, (x + w[0]) & M); w = z32(o + 32, (z + w[1]) & M, (y + f(o + 16)) & M);
    [x, z] = [z, x];
  }
  return h16((h16(v[0], w[0]) + mix(y) * K1 + z) & M, (h16(v[1], w[1]) + x) & M);
}
module.exports = { cityhash };
