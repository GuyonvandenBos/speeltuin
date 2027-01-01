'use strict';
// Leest een ETS2-save (game.sii en info.sii). Schrijft nooit iets naar de savemap.
const fs = require('fs'), crypto = require('crypto'), zlib = require('zlib');
// Vaste sleutel van het savebestandsformaat; hij is voor iedereen gelijk en dus geen geheim.
const SLEUTEL = Buffer.from('2a5fcb1791d22fb60245b3d8369ed0b2c27371563fbf1f3c9edf6b11825a5d0a', 'hex');

function ontcijfer(b) {
  if (b.toString('latin1', 0, 4) !== 'ScsC') return b;
  const d = crypto.createDecipheriv('aes-256-cbc', SLEUTEL, b.subarray(36, 52));
  return zlib.inflateSync(Buffer.concat([d.update(b.subarray(56)), d.final()]));
}

// Zoekt in een binaire save (BSII) het onderdeel `soort` en geeft de gevraagde velden terug.
function leesBsii(b, soort, velden) {
  let p = 8;
  const versie = b.readUInt32LE(4);
  const u32 = () => { const v = b.readUInt32LE(p); p += 4; return v; };
  const tekst = () => { const n = u32(), s = b.toString('utf8', p, p + n); p += n; return s; };
  const u64 = () => { const v = b.readBigUInt64LE(p); p += 8; return v; };
  const sla = n => () => { p += n; };
  const id = () => { const n = b[p++]; p += n === 255 ? 8 : 8 * n; };
  const S = { 1: tekst, 3: u64, 5: sla(4), 7: sla(8), 9: sla(12), 0x11: sla(12), 0x17: sla(16), 0x19: sla(versie === 1 ? 28 : 32),
    0x25: sla(4), 0x27: u32, 0x29: sla(2), 0x2b: sla(2), 0x2f: u32, 0x31: u64, 0x33: u64, 0x35: sla(1), 0x37: u32, 0x39: id, 0x3b: id, 0x3d: id };
  const waarde = t => {
    if (S[t]) return S[t]();
    if (!S[t - 1]) throw new Error('onbekend veldtype 0x' + t.toString(16) + ' in de save');
    const n = u32(), a = []; for (let i = 0; i < n; i++) a.push(S[t - 1]()); return a;
  };
  const defs = {};
  while (p < b.length) {
    const t = u32();
    if (t === 0) {
      if (!b[p++]) break;
      const nr = u32(), naam = tekst(), v = [];
      for (;;) {
        const ty = u32(); if (!ty) break;
        v.push([tekst(), ty]);
        if (ty === 0x37) for (let k = u32(); k > 0; k--) { u32(); tekst(); }
      }
      defs[nr] = { naam, v };
    } else {
      const d = defs[t]; if (!d) throw new Error('onbekend onderdeel in de save');
      id(); const o = {};
      for (const [naam, ty] of d.v) { const w = waarde(ty); if (velden.includes(naam)) o[naam] = w; }
      if (d.naam === soort) return o;
    }
  }
  return null;
}

function ontdekt(bestand) {
  const b = ontcijfer(fs.readFileSync(bestand)), soort = b.toString('latin1', 0, 4);
  let lijst;
  if (soort === 'BSII') lijst = leesBsii(b, 'economy', ['discovered_items'])?.discovered_items;
  else if (soort === 'SiiN') lijst = Array.from(b.toString('latin1').matchAll(/^\s*discovered_items\[\d+\]:\s*(\d+)/gm), m => BigInt(m[1]));
  if (!lijst) throw new Error('geen ontdekte wegen gevonden in ' + bestand);
  return new Set(lijst);
}

// Floats staan in tekstsaves soms als "&3ea0b0c1" (de ruwe bits).
function getal(s) {
  if (!s.startsWith('&')) return Number(s);
  const b = Buffer.alloc(4); b.writeUInt32BE(parseInt(s.slice(1), 16)); return b.readFloatBE(0);
}
function info(bestand) {
  try {
    const t = ontcijfer(fs.readFileSync(bestand)).toString('utf8');
    const m = /info_explored_ratio:\s*(\S+)/.exec(t);
    const mods = Array.from(t.matchAll(/"mod\|[^|]*\|([^"]*)"/g), x => x[1]);
    return { deel: m ? getal(m[1]) : null, mods };
  } catch { return { deel: null, mods: [] }; }
}
module.exports = { ontdekt, info, ontcijfer, leesBsii, getal };
