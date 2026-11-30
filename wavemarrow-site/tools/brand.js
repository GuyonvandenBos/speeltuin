// Maakt de PNG-iconen en de deelafbeelding (og.png) uit HTML/SVG, met de eigen lettertypes.
// Gebruik: node tools/brand.js   (vanuit wavemarrow-site/)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STATIC = path.join(ROOT, 'src', 'static');
const font = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(STATIC, 'assets', 'fonts', f)).toString('base64');
const fontsCss = `@font-face{font-family:"Space Grotesk";src:url(${font('spacegrotesk.woff2')}) format("woff2");font-weight:300 700}
@font-face{font-family:"Inter";src:url(${font('inter.woff2')}) format("woff2");font-weight:100 900}`;
const svg = fs.readFileSync(path.join(STATIC, 'favicon.svg'), 'utf8');

const wave = 'M0 30 C 75 0, 150 0, 225 30 S 375 60, 450 30 S 600 0, 675 30 S 825 60, 900 30';
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fontsCss}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#F6FAE4;font-family:Inter,sans-serif;color:#111318;position:relative;overflow:hidden}
.wrap{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between}
.logo{display:flex;align-items:center;gap:16px}.tile{width:60px;height:60px;border-radius:17px;background:#D7F75B;display:grid;place-items:center}
.word{font-family:"Space Grotesk";font-weight:700;font-size:38px;letter-spacing:-1px}
h1{font-family:"Space Grotesk";font-weight:700;font-size:84px;line-height:1.02;letter-spacing:-3px;margin:0;max-width:900px}
.mark{background:#D7F75B;border-radius:16px;padding:0 14px}
.foot{display:flex;justify-content:space-between;align-items:center;font-size:26px;color:#3E4552}
.foot b{font-family:"Space Grotesk";color:#111318}
.wave{position:absolute;right:-40px;top:170px;width:560px;height:60px;opacity:.9}
</style></head><body>
<svg class="wave" viewBox="0 0 900 60" preserveAspectRatio="none"><path d="${wave}" fill="none" stroke="#111318" stroke-width="6" stroke-linecap="round"/></svg>
<div class="wrap">
<div class="logo"><div class="tile">${svg.replace('<svg ', '<svg width="60" height="60" ')}</div><span class="word">wavemarrow</span></div>
<h1>Websites en apps die <span class="mark">werken</span> voor je bedrijf.</h1>
<div class="foot"><span>Web- en app-designer &middot; Guyon van den Bos</span><b>wavemarrow.nl</b></div>
</div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.setContent(og, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(STATIC, 'og.png') });
  for (const [name, size, pad] of [['favicon-32.png', 32, 0], ['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0]]) {
    const ip = await b.newPage({ viewport: { width: size, height: size } });
    const inner = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
    // apple-touch-icon zonder transparante hoeken (iOS rondt zelf af)
    const bg = name === 'apple-touch-icon.png' ? '#D7F75B' : 'transparent';
    await ip.setContent(`<html><body style="margin:0;background:${bg}">${name === 'apple-touch-icon.png' ? inner.replace('rx="18"', 'rx="0"') : inner}</body></html>`);
    await ip.screenshot({ path: path.join(STATIC, name), omitBackground: bg === 'transparent' });
    await ip.close();
  }
  await b.close();
  console.log('brand assets ok');
})();
