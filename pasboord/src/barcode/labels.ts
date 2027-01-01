import type { BarcodeType } from './types';

export const barcodeLabels: Record<BarcodeType, string> = {
  ean13: 'EAN-13', ean8: 'EAN-8', upca: 'UPC-A', upce: 'UPC-E', code128: 'Code 128', code39: 'Code 39',
  itf: 'ITF', codabar: 'Codabar', qr: 'QR', aztec: 'Aztec', pdf417: 'PDF417',
};
