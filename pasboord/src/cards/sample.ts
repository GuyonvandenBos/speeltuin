import type { Card } from './types';

/** Made-up numbers, only to judge the design. Goes away once cards can be added. */
export const sampleCards: Card[] = [
  { id: 'jumbo', name: 'Jumbo', color: 'yellow', favourite: true, timesUsed: 41, barcode: { type: 'ean13', data: '2612345678905' } },
  { id: 'bieb', name: 'Bibliotheek', color: 'white', favourite: true, timesUsed: 9, barcode: { type: 'codabar', data: 'A20015004321B' }, note: 'Pincode staat in mijn wachtwoordkluis' },
  { id: 'zeil', name: 'Zeilvereniging', color: 'navy', favourite: true, timesUsed: 7, barcode: { type: 'qr', data: 'ZV-LID-004217' }, note: 'Ook voor de toegang tot de steiger' },
  { id: 'ah', name: 'Albert Heijn', color: 'sky', favourite: false, timesUsed: 23, barcode: { type: 'ean13', data: '2620012345678' } },
  { id: 'gym', name: 'Sportschool', color: 'green', favourite: false, timesUsed: 18, barcode: { type: 'code128', data: '00048213' } },
  { id: 'ikea', name: 'IKEA Family', color: 'blue', favourite: false, timesUsed: 6, barcode: { type: 'itf', data: '0627598012345678' } },
  { id: 'gamma', name: 'Gamma', color: 'navy', favourite: false, timesUsed: 4, barcode: { type: 'code39', data: '0091-4471' } },
  { id: 'hema', name: 'HEMA', color: 'red', favourite: false, timesUsed: 3, barcode: { type: 'ean8', data: '01234565' } },
  { id: 'wandel', name: '3-daagse', color: 'green', favourite: false, timesUsed: 1, barcode: { type: 'pdf417', data: '3DG-2026-000118' } },
];
