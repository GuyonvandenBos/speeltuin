// Maakt de PNG-iconen uit icon.svg. Gebruik: node tools/icons.js
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const dumbbell = svg.match(/<g[\s\S]*<\/g>/)[0];
const out = (f) => new URL(`../public/icons/${f}`, import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(file, size, html) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
  await page.screenshot({ path: out(file), omitBackground: true });
}
const full = (s) => svg.replace('<svg ', `<svg width="${s}" height="${s}" `);
await shot('icon-192.png', 192, full(192));
await shot('icon-512.png', 512, full(512));
// Maskable: volledig gevuld, dumbbell binnen de veilige zone (80%).
await shot('maskable-512.png', 512, `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f1115"/><g transform="translate(256 256) scale(.78) translate(-256 -256)">${dumbbell}</g></svg>`);
// Apple: geen transparantie, iOS rondt zelf af.
await shot('apple-touch-icon.png', 180, `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f1115"/><g transform="translate(256 256) scale(.9) translate(-256 -256)">${dumbbell}</g></svg>`);
// Badge (Android-statusbalk): wit silhouet op transparant.
await shot('badge.png', 96, `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 512 512"><g transform="translate(256 256) scale(1.15) translate(-256 -256)">${dumbbell.replace('#c8f135', '#ffffff')}</g></svg>`);
await browser.close();
console.log('iconen gemaakt');
