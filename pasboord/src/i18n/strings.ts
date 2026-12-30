export const nl = {
  favourites: 'Favorieten',
  mostUsed: 'Meest gebruikt',
  search: 'Zoek een pas',
  clearSearch: 'Zoekopdracht wissen',
  add: 'Pas toevoegen',
  noResults: (q: string) => `Geen pas gevonden voor "${q}".`,
  openCard: (name: string) => `${name}, pas openen`,
  close: 'Sluiten',
  barcodeOf: (name: string, digits: string) => `Barcode van ${name}, nummer ${digits}`,
  applePayTip: 'Scan eerst je pas. Druk daarna twee keer op de zijknop voor Apple Pay.',
  notYet: 'Nog niet gebouwd',
  notYetBody: 'Dit is een voorbeeld om de stijl te beoordelen. Passen toevoegen komt hierna.',
};

export type Strings = typeof nl;

export const en: Strings = {
  favourites: 'Favourites',
  mostUsed: 'Most used',
  search: 'Find a card',
  clearSearch: 'Clear search',
  add: 'Add card',
  noResults: (q) => `No card found for "${q}".`,
  openCard: (name) => `${name}, open card`,
  close: 'Close',
  barcodeOf: (name, digits) => `Barcode for ${name}, number ${digits}`,
  applePayTip: 'Scan your card first, then double-press the side button for Apple Pay.',
  notYet: 'Not built yet',
  notYetBody: 'This is a preview to judge the style. Adding cards comes next.',
};
