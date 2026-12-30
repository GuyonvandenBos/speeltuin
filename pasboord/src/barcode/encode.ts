import bwip from 'bwip-js/generic';

import type { Barcode, BarcodeType } from './types';

/** Black and white modules, without any size yet. Bars alternate and start with a black one. */
export type BarcodeSymbol =
  | { kind: 'bars'; widths: number[]; columns: number; quiet: number }
  | { kind: 'grid'; cells: number[]; columns: number; rows: number; rowHeight: number; quiet: number };

const encoders: Record<BarcodeType, { bcid: string; quiet: number; rowHeight?: number }> = {
  // The quiet zone is the empty space each standard asks for, in modules, on both sides.
  qr: { bcid: 'qrcode', quiet: 4 },
  ean13: { bcid: 'ean13', quiet: 11 },
  ean8: { bcid: 'ean8', quiet: 7 },
  upca: { bcid: 'upca', quiet: 9 },
  upce: { bcid: 'upce', quiet: 9 },
  code128: { bcid: 'code128', quiet: 10 },
  code39: { bcid: 'code39', quiet: 10 },
  itf: { bcid: 'interleaved2of5', quiet: 10 },
  pdf417: { bcid: 'pdf417', quiet: 2, rowHeight: 3 },
  aztec: { bcid: 'azteccode', quiet: 2 },
  codabar: { bcid: 'rationalizedCodabar', quiet: 10 },
};

type RawBars = { sbs: number[] };
type RawGrid = { pixs: number[]; pixx: number };

/** Throws when the data does not fit the type, for example a wrong check digit. */
export function encode({ type, data }: Barcode): BarcodeSymbol {
  const { bcid, quiet, rowHeight = 1 } = encoders[type];
  const [raw] = (bwip as unknown as { raw(o: object): (RawBars | RawGrid)[] }).raw({ bcid, text: data });

  if ('pixs' in raw) {
    // Not raw.pixy: for PDF417 that counts each row three times.
    const rows = raw.pixs.length / raw.pixx;
    return { kind: 'grid', cells: raw.pixs, columns: raw.pixx, rows, rowHeight, quiet };
  }
  // The list may end with a white space, which belongs to the quiet zone.
  const widths = raw.sbs.length % 2 === 0 ? raw.sbs.slice(0, -1) : raw.sbs;
  return { kind: 'bars', widths, columns: widths.reduce((a, b) => a + b, 0), quiet };
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface BarcodeDrawing { width: number; height: number; rects: Rect[] }

/**
 * Turns a symbol into rectangles in whole screen pixels, quiet zone included.
 * Whole pixels matter: a bar of 2.4 pixels gets a blurry edge that scanners dislike.
 */
export function draw(symbol: BarcodeSymbol, maxWidth: number, maxHeight: number): BarcodeDrawing {
  const across = symbol.columns + symbol.quiet * 2;

  if (symbol.kind === 'bars') {
    const m = Math.max(1, Math.floor(maxWidth / across));
    const rects: Rect[] = [];
    let x = symbol.quiet;
    symbol.widths.forEach((w, i) => {
      if (i % 2 === 0) rects.push({ x: x * m, y: 0, w: w * m, h: Math.round(maxHeight) });
      x += w;
    });
    return { width: across * m, height: Math.round(maxHeight), rects };
  }

  const down = symbol.rows * symbol.rowHeight + symbol.quiet * 2;
  const m = Math.max(1, Math.floor(Math.min(maxWidth / across, maxHeight / down)));
  const rects: Rect[] = [];
  for (let r = 0; r < symbol.rows; r++) {
    for (let c = 0; c < symbol.columns; ) {
      const start = c;
      while (c < symbol.columns && symbol.cells[r * symbol.columns + c]) c++;
      if (c > start) {
        rects.push({
          x: (symbol.quiet + start) * m,
          y: (symbol.quiet + r * symbol.rowHeight) * m,
          w: (c - start) * m,
          h: symbol.rowHeight * m,
        });
      } else c++;
    }
  }
  return { width: across * m, height: down * m, rects };
}

/** Same, but turned a quarter when a long barcode would otherwise get bars too thin to scan. */
export function drawToFit(symbol: BarcodeSymbol, maxWidth: number, maxHeight: number, maxLength: number) {
  const across = symbol.columns + symbol.quiet * 2;
  const enough = 3;
  if (symbol.kind === 'grid' || maxWidth / across >= enough || maxLength <= maxWidth) {
    return { ...draw(symbol, maxWidth, maxHeight), turned: false };
  }
  const { width, height, rects } = draw(symbol, maxLength, maxHeight);
  return { width: height, height: width, rects: rects.map(({ x, y, w, h }) => ({ x: y, y: x, w: h, h: w })), turned: true };
}

export function toPath(rects: Rect[]): string {
  return rects.map(({ x, y, w, h }) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');
}
