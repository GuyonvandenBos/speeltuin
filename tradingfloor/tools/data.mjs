// Downloads hourly candles from Binance's public data site (no key) and caches them on disk.
// Behind a proxy, run node with NODE_USE_ENV_PROXY=1.
import fs from 'node:fs';
import path from 'node:path';
import { COINS, HOUR } from '../engine.js';

export async function load(dir, from, to) {
  fs.mkdirSync(dir, { recursive: true });
  const get = async coin => {
    const file = path.join(dir, `${coin}.json`);
    const rows = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [];
    let t = rows.length ? rows.at(-1)[0] + HOUR : from;
    while (t + HOUR <= to) {
      const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=1h&limit=1000&startTime=${t}&endTime=${to - 1}`);
      if (!r.ok) throw new Error(`${coin}: HTTP ${r.status}`);
      const k = await r.json(); if (!k.length) break;
      for (const x of k) if (x[6] < to) rows.push([x[0], +x[1], +x[2], +x[3], +x[4], Math.round(+x[7])]);
      t = k.at(-1)[0] + HOUR;
    }
    fs.writeFileSync(file, JSON.stringify(rows));
    return [coin, rows.filter(k => k[0] >= from && k[0] < to)];
  };
  return Object.fromEntries(await Promise.all(COINS.map(get)));
}
