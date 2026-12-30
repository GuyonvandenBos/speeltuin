import type { Barcode } from '@/barcode/types';

export type Draft =
  | { kind: 'scanned'; barcode: Barcode; assumedLetters: boolean }
  | { kind: 'typed' }
  | { kind: 'photos' };

/**
 * What the scan screen hands to the form. Kept here and not in the route, because a route is a web
 * address and could change special characters in the barcode.
 */
let draft: Draft = { kind: 'typed' };

export const setDraft = (next: Draft) => void (draft = next);
export const getDraft = () => draft;
