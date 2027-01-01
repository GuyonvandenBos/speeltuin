'use strict';
// Zet de bestanden uit public/ in pagina.js, zodat de worker ze zelf kan laten zien. Wrangler draait dit vanzelf voor het uitrollen.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const map = path.join(__dirname, 'public'), uit = {};
for (const f of fs.readdirSync(map).sort()) {
  const b = fs.readFileSync(path.join(map, f)), tekst = !f.endsWith('.png');
  uit['/' + (f === 'index.html' ? '' : f)] = { type: TYPES[path.extname(f)], merk: '"' + createHash('sha256').update(b).digest('hex').slice(0, 16) + '"', tekst, inhoud: b.toString(tekst ? 'utf8' : 'base64') };
}
fs.writeFileSync(path.join(__dirname, 'pagina.js'), 'export default ' + JSON.stringify(uit) + ';\n');
