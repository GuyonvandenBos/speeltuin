/** @jest-environment node */
import { readFileSync } from 'fs';
import { join } from 'path';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

import { draw, drawToFit, encode, type BarcodeDrawing } from '@/barcode/encode';
import { readable } from '@/barcode/readable';
import { barcodeTypes, type Barcode, type BarcodeType } from '@/barcode/types';
import { sampleCards } from '@/testing/samples';

// A second, independent library reads back exactly the rectangles the app puts on screen.
beforeAll(async () => {
  const file = readFileSync(join(__dirname, '../../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'));
  const wasmBinary = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
});

function toImage({ width, height, rects }: BarcodeDrawing): ImageData {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const r of rects)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

async function scan(barcode: Barcode) {
  // 390 points wide on a 3x screen, like most iPhones.
  const found = await readBarcodes(toImage(draw(encode(barcode), 382 * 3, 270 * 3)), { tryHarder: true });
  expect(found).toHaveLength(1);
  return found[0];
}

const format: Record<BarcodeType, string> = {
  qr: 'QRCode', ean13: 'EAN13', ean8: 'EAN8', upca: 'EAN13', upce: 'UPCE', code128: 'Code128',
  code39: 'Code39', itf: 'ITF', pdf417: 'PDF417', aztec: 'Aztec', codabar: 'Codabar',
};

const cases: Barcode[] = [
  { type: 'qr', data: '0012345' },
  { type: 'qr', data: 'https://voorbeeld.nl/pas?nr=0042&naam=Zoë' },
  { type: 'ean13', data: '8712345678906' },
  { type: 'ean8', data: '01234565' },
  { type: 'code128', data: '00123456789012' },
  { type: 'code128', data: '00-Ab c/9' },
  { type: 'code39', data: '00A-12' },
  { type: 'itf', data: '00123456' },
  { type: 'pdf417', data: '00PAS 417-abc' },
  { type: 'aztec', data: '00Aztec 9' },
  { type: 'codabar', data: 'A0012345B' },
];

test.each(cases)('$type "$data" scans back exactly', async (barcode) => {
  const result = await scan(barcode);
  expect(result.text).toBe(barcode.data);
  expect(result.format).toBe(format[barcode.type]);
});

test.each(cases)('$type "$data" fills its drawing, with an even quiet zone', (barcode) => {
  const symbol = encode(barcode);
  const { width, height, rects } = draw(symbol, 1146, 810);
  const m = width / (symbol.columns + symbol.quiet * 2);
  const edge = symbol.quiet * m;
  expect(Number.isInteger(m)).toBe(true);
  expect(Math.min(...rects.map((r) => r.x))).toBe(edge);
  expect(Math.max(...rects.map((r) => r.x + r.w))).toBe(width - edge);
  const vertical = symbol.kind === 'grid' ? edge : 0;
  expect(Math.min(...rects.map((r) => r.y))).toBe(vertical);
  expect(Math.max(...rects.map((r) => r.y + r.h))).toBe(height - vertical);
});

test('a long Code 128 is turned on a small screen and still scans', async () => {
  const long: Barcode = { type: 'code128', data: 'ABCDEFGHIJ-0123456789-KLMNOP' };
  const drawing = drawToFit(encode(long), 742, 320, 1000);
  expect(drawing.turned).toBe(true);
  expect(drawing.width).toBe(320);
  const [found] = await readBarcodes(toImage(drawing), { tryHarder: true, tryRotate: true });
  expect(found.text).toBe(long.data);
  expect(drawToFit(encode({ type: 'ean13', data: '8712345678906' }), 742, 320, 1000).turned).toBe(false);
});

test('UPC-A is the same barcode as EAN-13 with an extra zero in front', async () => {
  const upca: Barcode = { type: 'upca', data: '012345678905' };
  expect((await scan(upca)).text).toBe('0012345678905');
  const asEan = encode({ type: 'ean13', data: '0012345678905' });
  expect((encode(upca) as { widths: number[] }).widths).toEqual((asEan as { widths: number[] }).widths);
});

test('UPC-E scans back as its full-length number', async () => {
  const result = await scan({ type: 'upce', data: '01234565' });
  expect(result.format).toBe('UPCE');
  expect(result.text).toBe('0012345000065');
});

test('every supported type has a test', () => {
  const tested = new Set([...cases.map((c) => c.type), 'upca', 'upce']);
  expect(barcodeTypes.filter((t) => !tested.has(t))).toEqual([]);
});

test('a wrong check digit is refused', () => {
  expect(() => encode({ type: 'ean13', data: '8712345678900' })).toThrow();
});

test('every sample card can be scanned', async () => {
  for (const { barcode } of sampleCards) if (barcode) expect((await scan(barcode)).text).toBe(barcode.data);
});

test('the number under the barcode only gets spaces', () => {
  expect(readable({ type: 'ean13', data: '0012345678905' })).toBe('0 012345 678905');
  for (const c of cases) expect(readable(c).replace(/ /g, '')).toBe(c.data.replace(/ /g, ''));
});
