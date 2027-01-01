'use strict';
// Maakt de koppeling met het doorgeefluik. Gebruik: node tools/koppel.js https://ets2-brug.<naam>.workers.dev
// Token en sleutel blijven op deze pc; alleen de vingerafdruk van het token wordt getoond.
const fs = require('fs'), path = require('path'), { randomBytes, createHash } = require('crypto'), { cachemap } = require('../lib/zoek');
const adres = process.argv[2]; if (!/^https:\/\/[\w.-]+\/?$/.test(adres || '')) { console.error('Geef het adres van het doorgeefluik mee.'); process.exit(1); }
const f = path.join(cachemap(), 'brug.json'); let oud = {}; try { oud = JSON.parse(fs.readFileSync(f)); } catch {}
const i = { adres: adres.replace(/\/$/, ''), token: oud.token || randomBytes(32).toString('base64url'), sleutel: oud.sleutel || randomBytes(32).toString('base64url') };
fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(i, null, 2));
console.log(createHash('sha256').update(i.token).digest('hex'));
