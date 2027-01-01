'use strict';
// Zoekt waar Steam, het spel en de saves staan.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const bestaat = p => { try { fs.accessSync(p); return true; } catch { return false; } };
const mappen = p => { try { return fs.readdirSync(p, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(p, d.name)); } catch { return []; } };

function register(sleutel, naam) {
  if (process.platform !== 'win32') return null;
  try {
    const r = execFileSync('reg', ['query', sleutel, '/v', naam], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    const m = /REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m.exec(r);
    return m && m[1].replace(/%([^%]+)%/g, (a, v) => process.env[v] ?? a);
  } catch { return null; }
}
// Zelfde map, anders geschreven (hoofdletters, / of \\), telt maar een keer.
function uniek(paden) {
  const gezien = new Set();
  return paden.filter(Boolean).map(p => path.normalize(p)).filter(p => {
    const k = process.platform === 'win32' ? p.toLowerCase() : p;
    return !gezien.has(k) && gezien.add(k) && bestaat(p);
  });
}
function steam() {
  return uniek([register('HKCU\\Software\\Valve\\Steam', 'SteamPath'), path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam')]);
}
function spelmap() {
  const libs = [];
  for (const s of steam()) {
    libs.push(s);
    try { for (const m of fs.readFileSync(path.join(s, 'steamapps', 'libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) libs.push(m[1].replace(/\\\\/g, '\\')); } catch {}
  }
  return libs.map(l => path.join(l, 'steamapps', 'common', 'Euro Truck Simulator 2')).find(p => bestaat(path.join(p, 'base_map.scs'))) || null;
}
function saveMappen() {
  const uit = [];
  for (const s of steam()) for (const u of mappen(path.join(s, 'userdata'))) uit.push(path.join(u, '227300', 'remote', 'profiles'));
  const docs = [register('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', 'Personal'), path.join(os.homedir(), 'Documents')];
  for (const d of new Set(docs.filter(Boolean))) uit.push(path.join(d, 'Euro Truck Simulator 2', 'profiles'));
  return uniek(uit);
}
function naam(hex) {
  return /^([0-9a-f]{2})+$/i.test(hex) ? Buffer.from(hex, 'hex').toString('utf8') : hex;
}
// Alle profielen met hun saves, nieuwste eerst.
function profielen(extra) {
  const uit = [];
  for (const m of extra ? [extra] : saveMappen()) for (const p of mappen(m)) {
    const saves = [];
    for (const s of mappen(path.join(p, 'save'))) {
      const bestand = path.join(s, 'game.sii');
      try { const st = fs.statSync(bestand); saves.push({ bestand, info: path.join(s, 'info.sii'), tijd: st.mtimeMs, grootte: st.size }); } catch {}
    }
    if (saves.length) uit.push({ id: path.basename(p), naam: naam(path.basename(p)), saves: saves.sort((a, b) => b.tijd - a.tijd) });
  }
  return uit.sort((a, b) => b.saves[0].tijd - a.saves[0].tijd);
}
// In de eigen map, en niet in AppData: Windows laat apps uit de Store daar soms een eigen, afgeschermde kopie zien.
function cachemap() { return path.join(__dirname, '..', 'gegevens'); }
module.exports = { spelmap, profielen, cachemap, naam };
