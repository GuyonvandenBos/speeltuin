'use strict';
// Leest live je truck uit via de open telemetrieplugin scs-telemetry.dll (RenCloud, ook gebruikt door ETS2LA).
// De plugin zet de gegevens in gedeeld geheugen; PowerShell leest dat alleen uit.
const { spawn } = require('child_process');
const GROOTTE = 3200;
const SCRIPT = `
$ErrorActionPreference='Stop'; $b=New-Object byte[] ${GROOTTE}; $v=$null; $n=0
while($true){
  if(($n++ % 25) -eq 0 -and -not (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue)){ break }
  try{
    if(-not $v){ $m=[IO.MemoryMappedFiles.MemoryMappedFile]::OpenExisting('Local\\SCSTelemetry',[IO.MemoryMappedFiles.MemoryMappedFileRights]::Read); $v=$m.CreateViewAccessor(0,${GROOTTE},[IO.MemoryMappedFiles.MemoryMappedFileAccess]::Read) }
    [void]$v.ReadArray(0,$b,0,${GROOTTE}); [Console]::Out.WriteLine([Convert]::ToBase64String($b)); Start-Sleep -Milliseconds 200
  }catch{ $v=$null; [Console]::Out.WriteLine('-'); Start-Sleep -Seconds 2 }
}`;
// Plekken in het geheugen volgens scs-telemetry-common.hpp, plugin 1.12.
function lading(b) {
  const t = o => { const e = b.indexOf(0, o); return b.toString('utf8', o, Math.min(e < 0 ? o + 64 : e, o + 64)); }, kant = o => ({ stadId: t(o), stad: t(o + 64), bedrijfId: t(o + 128), bedrijf: t(o + 192) });
  const naar = kant(2684); return naar.stadId && naar.bedrijfId ? { wat: t(2620), geladen: !!b[1564], naar, van: kant(2940) } : null;
}
function ontleed(b) {
  if (b.length < GROOTTE || !b[0]) return null;
  const f = o => b.readFloatLE(o), d = o => b.readDoubleLE(o), x = d(2200), z = d(2216), draai = d(2224);
  if (![x, z, draai, f(948)].every(Number.isFinite) || (!x && !z)) return null;
  return { pauze: !!b[4], x, z, koers: draai * 2 * Math.PI, snelheid: f(948), max: Math.max(0, f(1068)), brandstof: f(1000), tank: f(704), bereik: f(1008), lading: lading(b) };
}
function volg(meld) {
  let uit = '', p = null, gestopt = false;
  const start = () => {
    p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', d => { uit += d; const r = uit.split('\n'); uit = r.pop(); const l = r.at(-1)?.trim(); if (l) meld(l === '-' ? null : ontleed(Buffer.from(l, 'base64'))); });
    p.on('error', () => meld(null)); p.on('exit', () => { if (!gestopt) setTimeout(start, 5000); });
  };
  start(); process.on('exit', () => p?.kill());
  return () => { gestopt = true; p?.kill(); };
}
module.exports = { volg, ontleed, GROOTTE };
