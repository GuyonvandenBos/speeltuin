import { encode } from './encode';
import type { Barcode, BarcodeType } from './types';

export interface ScanResult {
  barcode: Barcode;
  /** Codabar needs a start and stop letter, but some readers leave them out. Then we assume A. */
  assumedLetters: boolean;
}

/** Names used by expo-camera and by zxing, side by side. */
const names: Record<string, BarcodeType> = {
  qr: 'qr', QRCode: 'qr',
  ean13: 'ean13', EAN13: 'ean13',
  ean8: 'ean8', EAN8: 'ean8',
  upc_a: 'upca', UPCA: 'upca',
  upc_e: 'upce', UPCE: 'upce',
  code128: 'code128', Code128: 'code128',
  code39: 'code39', Code39: 'code39', Code39Std: 'code39',
  itf14: 'itf', ITF: 'itf', ITF14: 'itf',
  pdf417: 'pdf417', PDF417: 'pdf417',
  aztec: 'aztec', Aztec: 'aztec', AztecCode: 'aztec',
  codabar: 'codabar', Codabar: 'codabar',
};

/** The last digit of every EAN and UPC number, calculated from the others. */
export function checkDigit(digits: string): string {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[digits.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

/** The full 12-digit number behind a short 8-digit UPC-E. */
export function expandUpcE(short: string): string {
  const [n, a, b, c, d, e, f, check] = short;
  if (f <= '2') return `${n}${a}${b}${f}0000${c}${d}${e}${check}`;
  if (f === '3') return `${n}${a}${b}${c}00000${d}${e}${check}`;
  if (f === '4') return `${n}${a}${b}${c}${d}00000${e}${check}`;
  return `${n}${a}${b}${c}${d}${e}0000${f}${check}`;
}

function shortenUpcE(data: string): string | null {
  if (data.length === 6) data = `0${data}`;
  if (data.length === 7) return data + checkDigit(expandUpcE(`${data}0`).slice(0, 11));
  if (data.length === 8) return data;
  const long = data.length === 13 && data[0] === '0' ? data.slice(1) : data;
  if (long.length !== 12) return null;
  // Try every short form and keep the one that expands to exactly this number.
  const [n, m, p] = [long[0], long.slice(1, 6), long.slice(6, 11)];
  const candidates = [
    `${m.slice(0, 2)}${p.slice(2)}${m[2]}`, `${m.slice(0, 3)}${p.slice(3)}3`, `${m.slice(0, 4)}${p[4]}4`, `${m}${p[4]}`,
  ].map((six) => `${n}${six}${long[11]}`);
  return candidates.find((s) => expandUpcE(s) === long) ?? null;
}

/** Turns what a reader reports into the barcode as it is on the card. Null when it cannot be redrawn. */
export function fromScan(format: string, data: string): ScanResult | null {
  let type = names[format];
  if (!type || !data) return null;
  let assumedLetters = false;

  if (type === 'ean13') {
    // UPC-A is EAN-13 with a zero in front, bar for bar the same. expo-camera takes that zero off
    // but still says "ean13"; other readers keep it on.
    if (data.length === 12) type = 'upca';
    else if (data.length === 13 && data[0] === '0') [type, data] = ['upca', data.slice(1)];
  } else if (type === 'upca' && data.length === 13 && data[0] === '0') {
    data = data.slice(1);
  } else if (type === 'upce') {
    const short = shortenUpcE(data);
    if (!short) return null;
    data = short;
  } else if (type === 'codabar') {
    data = data.toUpperCase();
    if (!/^[A-D].*[A-D]$/.test(data)) {
      data = `A${data}A`;
      assumedLetters = true;
    }
  }

  const barcode = { type, data };
  return canDraw(barcode) ? { barcode, assumedLetters } : null;
}

export function canDraw(barcode: Barcode): boolean {
  try {
    encode(barcode);
    return true;
  } catch {
    return false;
  }
}

/** These types have no built-in check, so one bad camera frame can give a wrong number. */
export const needsSecondLook = (type: BarcodeType) => type === 'itf' || type === 'code39' || type === 'codabar';

/** Control characters and unreadable bytes may not survive the trip through a text field. */
// eslint-disable-next-line no-control-regex
export const hasSpecialCharacters = (data: string) => /[\x00-\x1f\x7f\ufffd]/.test(data);
