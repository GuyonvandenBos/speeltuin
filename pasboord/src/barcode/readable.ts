import type { Barcode } from './types';

const groups: Partial<Record<Barcode['type'], number[]>> = {
  ean13: [1, 6, 6],
  ean8: [4, 4],
  upca: [1, 5, 5, 1],
  upce: [1, 6, 1],
};

/** The number as printed under a real barcode. Only spaces are added, for reading. */
export function readable({ type, data }: Barcode): string {
  const sizes = groups[type];
  if (!sizes || data.length !== sizes.reduce((a, b) => a + b, 0)) return data;
  let at = 0;
  return sizes.map((n) => data.slice(at, (at += n))).join(' ');
}
