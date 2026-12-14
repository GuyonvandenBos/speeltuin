/*
  Alles wat per zaak verschilt staat in dit bestand.
  Nieuwe lead: kopieer de map demos/grillroom/ naar demos/<slug>/ en vul dit in.
  Leeg gelaten ('' of null) = de pagina toont zelf een [plek om in te vullen].
  Kleuren: de variabelen bovenaan in index.html (--accent, --ink, --bg).
*/
window.ZAAK = {
  naam: 'Jouw Grillroom',
  plaats: '',          // 'Middelburg'
  straat: '',          // 'Voorbeeldstraat 1'
  postcode: '',        // '1234 AB'
  telefoon: '',        // '0118 123 456'
  bestellink: '',      // link naar de bestelsite
  foto: '',            // 'img/zaak.jpg', foto bij Over ons
  over: '',            // een paar zinnen over de zaak

  google: { score: '', aantal: '' },   // '4,5' en '120', alleen echte cijfers

  // true zolang tijden en postcodes nog voorbeelden zijn: dat staat er dan bij
  voorbeeld: true,

  // [open, dicht] of null voor een gesloten dag. Na middernacht mag: ['16:00', '01:00']
  tijden: {
    ma: null,
    di: ['16:00', '22:00'],
    wo: ['16:00', '22:00'],
    do: ['16:00', '22:00'],
    vr: ['16:00', '01:00'],
    za: ['16:00', '01:00'],
    zo: ['16:00', '22:00']
  },

  bezorgtijd: '',      // '45 min'
  bezorgkosten: '',    // '€ 2,00'
  zones: [             // postcodecijfers van en tot, met het minimale bestelbedrag
    { van: 1230, tot: 1234, minimum: '' },
    { van: 1235, tot: 1239, minimum: '' }
  ],

  // [gerecht, omschrijving, prijs]; prijs leeg = [€ —]
  menu: [
    { naam: 'Schotels', notitie: 'Met friet, salade en saus.', items: [
      ['Shoarmaschotel', '', ''],
      ['Kipshoarmaschotel', '', ''],
      ['Dönerschotel', '', ''],
      ['Falafelschotel', 'Vegetarisch', '']
    ]},
    { naam: 'Van de grill', items: [
      ['Mixed grill', 'Verschillende soorten vlees op één bord', ''],
      ['Spareribs', '', ''],
      ['Kipfilet', '', ''],
      ['Shaslick', '', '']
    ]},
    { naam: 'Broodjes', items: [
      ['Broodje shoarma', '', ''],
      ['Broodje döner', '', ''],
      ['Broodje kipshoarma', '', ''],
      ['Broodje falafel', 'Vegetarisch', '']
    ]},
    { naam: 'Kapsalon', notitie: 'Friet, vlees, gesmolten kaas en salade.', items: [
      ['Kapsalon shoarma', '', ''],
      ['Kapsalon döner', '', ''],
      ['Kapsalon kip', '', ''],
      ['Kapsalon falafel', 'Vegetarisch', '']
    ]},
    { naam: 'Turkse pizza', items: [
      ['Turkse pizza', 'Met salade en saus', ''],
      ['Turkse pizza met kaas', '', ''],
      ['Turkse pizza met döner', '', '']
    ]},
    { naam: 'Extra & drinken', items: [
      ['Friet', '', ''],
      ['Knoflooksaus', '', ''],
      ['Frisdrank', '', ''],
      ['Ayran', '', '']
    ]}
  ]
};
