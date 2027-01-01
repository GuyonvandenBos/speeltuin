import { checkDigit, expandUpcE, fromScan, hasSpecialCharacters } from '@/barcode/scan';
import { checkTyped, guessType } from '@/barcode/typed';

test('UPC-A as the iPhone camera reports it: first zero gone, but called ean13', () => {
  expect(fromScan('ean13', '012345678905')?.barcode).toEqual({ type: 'upca', data: '012345678905' });
  expect(fromScan('ean13', '712345678904')?.barcode).toEqual({ type: 'upca', data: '712345678904' });
});

test('UPC-A as other readers report it: with an extra zero', () => {
  expect(fromScan('EAN13', '0012345678905')?.barcode).toEqual({ type: 'upca', data: '012345678905' });
});

test('an ordinary EAN-13 is left alone', () => {
  expect(fromScan('ean13', '8712345678906')?.barcode).toEqual({ type: 'ean13', data: '8712345678906' });
});

test('EAN-8 keeps its leading zero', () => {
  expect(fromScan('ean8', '01234565')?.barcode.data).toBe('01234565');
});

test('UPC-E is stored short, however it is reported', () => {
  for (const data of ['01234565', '0123456', '123456', '012345000065', '0012345000065'])
    expect(fromScan('upc_e', data)?.barcode).toEqual({ type: 'upce', data: '01234565' });
});

test('every UPC-E ending goes long and back again', () => {
  for (let last = 0; last <= 9; last++) {
    const seven = `042512${last}`;
    const short = seven + checkDigit(expandUpcE(`${seven}0`).slice(0, 11));
    expect(fromScan('UPCE', expandUpcE(short))?.barcode.data).toBe(short);
  }
});

test('codabar without its letters gets them, and says so', () => {
  expect(fromScan('codabar', '0012345')).toEqual({ barcode: { type: 'codabar', data: 'A0012345A' }, assumedLetters: true });
  expect(fromScan('codabar', 'B0012345C')).toEqual({ barcode: { type: 'codabar', data: 'B0012345C' }, assumedLetters: false });
});

test('unknown or impossible codes are refused', () => {
  expect(fromScan('datamatrix', '123')).toBeNull();
  expect(fromScan('ean13', '8712345678900')).toBeNull();
  expect(fromScan('qr', '')).toBeNull();
});

test('typed numbers are checked, never silently completed', () => {
  expect(checkTyped({ type: 'ean13', data: '8712345678906' })).toBeNull();
  expect(checkTyped({ type: 'ean13', data: '871234567890' })).toBe('length');
  expect(checkTyped({ type: 'ean13', data: '8712345678907' })).toBe('check-digit');
  expect(checkTyped({ type: 'ean13', data: '87123x5678906' })).toBe('digits-only');
  expect(checkTyped({ type: 'upce', data: '01234565' })).toBeNull();
  expect(checkTyped({ type: 'itf', data: '123' })).toBe('even');
  expect(checkTyped({ type: 'codabar', data: '123' })).toBe('letters');
  expect(checkTyped({ type: 'code39', data: 'abc' })).toBe('characters');
  expect(checkTyped({ type: 'code128', data: '00 12' })).toBeNull();
});

test('the type is guessed from the number', () => {
  expect(guessType('8712345678906')).toBe('ean13');
  expect(guessType('012345678905')).toBe('upca');
  expect(guessType('01234565')).toBe('ean8');
  expect(guessType('0012')).toBe('code128');
});

test('special characters are noticed', () => {
  expect(hasSpecialCharacters('0012\u001d34')).toBe(true);
  expect(hasSpecialCharacters('Zoë 0012')).toBe(false);
});
