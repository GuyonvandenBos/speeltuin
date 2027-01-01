export const barcodeTypes = [
  'qr', 'ean13', 'ean8', 'upca', 'upce', 'code128', 'code39', 'itf', 'pdf417', 'aztec', 'codabar',
] as const;

export type BarcodeType = (typeof barcodeTypes)[number];

/** Data is always text. As a number it would lose its leading zeros. */
export interface Barcode {
  type: BarcodeType;
  data: string;
}
