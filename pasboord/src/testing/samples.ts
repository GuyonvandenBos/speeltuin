import type { Card } from '@/cards/types';
import type { Checklist } from '@/lists/types';

const base = { note: '', front: null, back: null, physical: false, home: null, homeText: '' };

/** Made-up cards for tests and for looking at the design. Never part of the app itself. */
export const sampleCards: Card[] = [
  { ...base, id: 'jumbo', name: 'Jumbo', color: 'yellow', favourite: true, position: 0, timesUsed: 41, barcode: { type: 'ean13', data: '2612345678905' } },
  { ...base, id: 'bieb', name: 'Bibliotheek', color: 'white', favourite: true, position: 1, timesUsed: 9, barcode: { type: 'codabar', data: 'A20015004321B' }, note: 'Pincode staat in mijn wachtwoordkluis' },
  { ...base, id: 'zeil', name: 'Zeilvereniging', color: 'navy', favourite: true, position: 2, timesUsed: 7, barcode: { type: 'qr', data: 'ZV-LID-004217' }, note: 'Ook voor de toegang tot de steiger' },
  { ...base, id: 'ah', name: 'Albert Heijn', color: 'sky', favourite: false, position: 3, timesUsed: 23, barcode: { type: 'ean13', data: '2620012345678' } },
  { ...base, id: 'gym', name: 'Sportschool', color: 'green', favourite: false, position: 4, timesUsed: 18, barcode: { type: 'code128', data: '00048213' } },
  { ...base, id: 'ikea', name: 'IKEA Family', color: 'blue', favourite: false, position: 5, timesUsed: 6, barcode: { type: 'itf', data: '0627598012345678' } },
  { ...base, id: 'gamma', name: 'Gamma', color: 'navy', favourite: false, position: 6, timesUsed: 4, barcode: { type: 'code39', data: '0091-4471' } },
  { ...base, id: 'hema', name: 'HEMA', color: 'red', favourite: false, position: 7, timesUsed: 3, barcode: { type: 'ean8', data: '01234565' } },
  { ...base, id: 'wandel', name: '3-daagse', color: 'green', favourite: false, position: 8, timesUsed: 1, barcode: { type: 'pdf417', data: '3DG-2026-000118' } },
];

export const sampleLists: Checklist[] = [
  {
    id: 'holiday', name: 'Vakantie', tickedAt: null, untouched: false,
    reminder: { kind: 'once', date: '2027-07-09', hour: 20, minute: 0 },
    items: [
      { id: 'h1', text: 'Zorgpas', cardId: null, checked: false, home: 'wallet', homeText: '' },
      { id: 'h2', text: 'Paspoort', cardId: null, checked: false, home: 'custom', homeText: 'Bureaula' },
    ],
  },
  {
    id: 'work', name: 'Werk', tickedAt: null, untouched: false,
    reminder: { kind: 'weekly', days: [1, 5], hour: 7, minute: 5 },
    items: [{ id: 'w1', text: '', cardId: 'jumbo', checked: false, home: null, homeText: '' }],
  },
];
