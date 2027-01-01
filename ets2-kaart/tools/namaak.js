'use strict';
// Maakt een klein namaakspel en een namaaksave, zodat testen kan zonder het echte spel.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { cityhash } = require('../lib/cityhash');
const LETTERS = '\0' + '0123456789abcdefghijklmnopqrstuvwxyz_';
const token = s => [...s].reduceRight((v, c) => v * 38n + BigInt(LETTERS.indexOf(c)), 0n);
const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; }, u64 = v => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
const f32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b; }, i32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x, i * 4)); return b; };

function scs(bestand, inhoud) {
  const data = [], index = [], meta = []; let plek = 64;
  const erbij = (hash, b, map) => {
    const z = zlib.deflateSync(b), i = meta.length; meta.push(((map ? 129 : 128) << 24 | i + 1) >>> 0, (z.length | 1 << 28) >>> 0, b.length, 0, plek / 16);
    index.push(u64(hash), u32(i), Buffer.from([1, 0, map ? 1 : 0, 0])); const vol = Buffer.alloc(Math.ceil(z.length / 16) * 16); z.copy(vol); data.push(vol); plek += vol.length;
  };
  inhoud.forEach((b, i) => Array.isArray(b) ? b[1] ? erbij(cityhash(b[0]), b[1]) : erbij(cityhash(b[0]), Buffer.alloc(32), true) : erbij(BigInt(i + 1), b));
  const I = zlib.deflateSync(Buffer.concat(index)), M = zlib.deflateSync(Buffer.concat(meta.map(u32))), h = Buffer.alloc(64);
  h.write('SCS#'); h.writeUInt16LE(2, 4); h.write('CITY', 8); h.writeUInt32LE(index.length / 3, 12); h.writeUInt32LE(I.length, 16); h.writeUInt32LE(meta.length, 20); h.writeUInt32LE(M.length, 24);
  h.writeBigUInt64LE(BigInt(plek), 28); h.writeBigUInt64LE(BigInt(plek + I.length), 36);
  fs.writeFileSync(bestand, Buffer.concat([h, ...data, I, M]));
}
const grens = (a, b, c, d) => {
  const x = Math.min(a, c) - 9, z = Math.min(b, d) - 9, x2 = Math.max(a, c) + 9, z2 = Math.max(b, d) + 9;
  return f32(x, 10, z, (x + z) / 2, (x - z2) / 2, x2, 20, z2, (x2 + z2) / 2, (x2 - z) / 2);
};
const deel = (t, nr, x, z, x2, z2, vlag, rest = Buffer.alloc(0)) => Buffer.concat([u32(t), u64(nr), grens(x, z, x2, z2), u32(vlag), Buffer.from([40]), rest]);
const knoop = (nr, x, z, vorige, volgende) => Buffer.concat([u64(nr), i32(Math.round(x * 256), 256 * 15, Math.round(z * 256)), f32(1, 0, 0, 0), u64(vorige), u64(volgende), u32(1)]);
// wegen: [nummer, x, z, x2, z2, verborgen, foute x van het eindknooppunt], kruispunten: [nummer, x, z, verborgen], steden: [id, x, z]
function sector({ wegen = [], kruispunten = [], steden = [] }) {
  let k = 0x7000000000000000n; const s = [];
  for (const [nr, a, b, c, d, v] of wegen) s.push(deel(3, nr, a, b, c, d, v ? 1 << 25 : 0));
  for (const [nr, a, b, v] of kruispunten) s.push(deel(4, nr, a, b, a, b, v ? 1 << 17 : 0));
  for (const [id, a, b] of steden) for (const [x, vlag] of [[a + 700, 3], [a, 0], [a - 900, 1]]) s.push(deel(12, ++k, x, b, x, b, vlag, Buffer.concat([u64(token(id)), f32(100, 100), u64(++k)])));
  for (const [nr, a, b, c, d, , ver] of wegen) s.push(knoop(++k, a, b, 0, nr), knoop(++k, ver ?? c, d, nr, 0));
  return Buffer.concat([u32(907), u32(0x00750461), u32(0), u32(3), ...s, Buffer.alloc(64)]);
}
const stadDef = ([id, , , naam, land]) => Buffer.from(`SiiNunit\n{\ncity_data : city.${id}\n{\n\tcity_name: "${naam}"\n\tcountry: ${land}\n}\n}\n`);
function spel(map, delen, steden) {
  fs.mkdirSync(map, { recursive: true });
  scs(path.join(map, 'base_map.scs'), [['map/europe'], ...delen.map(d => sector({ ...d, steden: [] })), sector({ steden })]);
  scs(path.join(map, 'def.scs'), steden.map(stadDef));
  scs(path.join(map, 'dlc_lak.scs'), [Buffer.from('geen kaart, alleen lak op een vrachtwagen')]);
}
function save(map, nrs, deel, tijd) {
  fs.mkdirSync(map, { recursive: true });
  const t = s => Buffer.concat([u32(Buffer.byteLength(s)), Buffer.from(s)]);
  const b = Buffer.concat([Buffer.from('BSII'), u32(3),
    u32(0), Buffer.from([1]), u32(1), t('bank'), u32(0x27), t('geld'), u32(0x37), t('soort'), u32(1), u32(0), t('gewoon'), u32(0),
    u32(1), Buffer.from([255]), u64(5), u32(100), u32(0),
    u32(0), Buffer.from([1]), u32(2), t('economy'), u32(0x3a), t('firmas'), u32(0x34), t('discovered_items'), u32(0),
    u32(2), Buffer.from([255]), u64(6), u32(1), Buffer.from([2]), u64(token('company')), u64(token('test')), u32(nrs.length), ...nrs.map(u64),
    u32(0), Buffer.from([0])]);
  const k = Buffer.from('2a5fcb1791d22fb60245b3d8369ed0b2c27371563fbf1f3c9edf6b11825a5d0a', 'hex'), iv = Buffer.alloc(16, 7), c = crypto.createCipheriv('aes-256-cbc', k, iv);
  const bestand = path.join(map, 'game.sii');
  fs.writeFileSync(bestand, Buffer.concat([Buffer.from('ScsC'), Buffer.alloc(32), iv, u32(b.length), c.update(zlib.deflateSync(b)), c.final()]));
  fs.writeFileSync(path.join(map, 'info.sii'), `SiiNunit\n{\nsave_container : _nameless.1 {\n info_explored_ratio: ${deel}\n}\n}\n`);
  if (tijd) fs.utimesSync(bestand, tijd, tijd);
}
module.exports = { spel, save, token };
