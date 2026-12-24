// Gebruik: node render.js            -> ../reel-01-salon.mp4 en ../reel-01-salon-omslag.jpg
//          node render.js 0.5 4.2    -> losse beelden in $TMPDIR, om te controleren
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process');
const path = require('path'), os = require('os'), { once } = require('events');
const FPS = 30, DUUR = 28, tmp = os.tmpdir(), uit = path.join(__dirname, '..', 'reel-01-salon');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + path.join(__dirname, 'reel.html')); await p.evaluate(() => document.fonts.ready);
  const shot = async (t, o) => { await p.evaluate(t => render(t), t); return p.screenshot({ type: 'jpeg', quality: 95, ...o }); };
  const los = process.argv.slice(2);
  if (los.length) { for (const t of los) await shot(+t, { path: path.join(tmp, `reel-${String(t).padStart(5, '0')}.jpg`) }); return b.close(); }
  const wav = path.join(tmp, 'reel-01.wav'); execFileSync('python3', [path.join(__dirname, 'muziek.py'), wav]);
  await shot(0, { path: uit + '-omslag.jpg' });
  const f = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-i', wav, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-t', DUUR, '-movflags', '+faststart', uit + '.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < FPS * DUUR; i++) if (!f.stdin.write(await shot(i / FPS))) await once(f.stdin, 'drain');
  f.stdin.end(); const [code] = await once(f, 'close'); await b.close(); process.exit(code);
})();
