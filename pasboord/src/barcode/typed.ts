import { canDraw, checkDigit, expandUpcE } from './scan';
import type { Barcode, BarcodeType } from './types';

export type TypedProblem = 'digits-only' | 'length' | 'check-digit' | 'even' | 'characters' | 'letters';

export const exactLength: Partial<Record<BarcodeType, number>> = { ean13: 13, ean8: 8, upca: 12, upce: 8 };

/** What is wrong with a number typed by hand, or null when it is fine. */
export function checkTyped({ type, data }: Barcode): TypedProblem | null {
  const length = exactLength[type];
  if (length || type === 'itf') {
    if (!/^\d+$/.test(data)) return 'digits-only';
    if (length && data.length !== length) return 'length';
    if (type === 'itf') return data.length % 2 ? 'even' : null;
    const full = type === 'upce' ? expandUpcE(data) : data;
    if (checkDigit(full.slice(0, -1)) !== full.at(-1)) return 'check-digit';
  }
  if (type === 'codabar' && !/^[A-D].+[A-D]$/.test(data)) return 'letters';
  return canDraw({ type, data }) ? null : 'characters';
}

/** The most likely type for a number, until the user picks one. */
export function guessType(data: string): BarcodeType {
  const fits = (['ean13', 'upca', 'ean8'] as const).find((type) => checkTyped({ type, data }) === null);
  return fits ?? 'code128';
}
