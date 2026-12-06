// Bundelt alle bestanden uit public/ in worker/files.gen.js, zodat de Worker ze zelf uitlevert.
// (Workers static assets uploaden lukt niet via elke API-token; zo werkt deployen altijd.)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('../public/', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (name.startsWith('_') || name.startsWith('.')) continue;
    const type = TYPES[extname(name)];
    if (!type) continue;
    const buf = readFileSync(p);
    files['/' + relative(root, p)] = { type, etag: '"' + createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"', b64: buf.toString('base64') };
  }
})(root);
writeFileSync(new URL('../worker/files.gen.js', import.meta.url), `// Gegenereerd door tools/build.js. Niet bewerken.\nexport const FILES = ${JSON.stringify(files)};\n`);
console.log(`${Object.keys(files).length} bestanden gebundeld`);
