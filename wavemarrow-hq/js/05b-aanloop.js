/* ================================================================== */
/* Aanloop: zorgen dat klanten naar jou toe komen                      */
/* Reviews, doorverwijzingen, socials en lokale netwerken.             */
/* ================================================================== */

/* Beloning voor doorverwijzen. Een voorstel; pas het hier aan als je iets anders wilt. */
const DOORVERWIJS = {
  aanbrenger: 'twee maanden onderhoud gratis (of € 50 korting op je volgende factuur als je geen onderhoud hebt)',
  nieuw: '€ 25 korting op hun website'
};

/* Teksten om te kopiëren. [vierkante haken] vul je zelf in. */
const AANLOOP_TEKSTEN = [
  { id: 'review', groep: 'oplevering', titel: 'Reviewverzoek (WhatsApp, op de dag van oplevering)', tekst: p => `Hoi [naam],\n\nJe site staat live! Bedankt voor het vertrouwen. Ben je er blij mee? Dan zou een korte Google-review me enorm helpen. Het kost je een minuutje:\n${p.reviewLink || '[reviewlink]'}\n\nEen zin over hoe het samenwerken ging is al genoeg.\n\nGroet,\n${p.eigenaar}` },
  { id: 'review2', groep: 'oplevering', titel: 'Herinnering (een week later, als er nog geen review is)', tekst: p => `Hoi [naam], hoe bevalt de nieuwe site? Krijg je al reacties van klanten?\n\nMocht je er nog niet aan toegekomen zijn: hier is de link voor de review nog even.\n${p.reviewLink || '[reviewlink]'}\n\nDank je wel!` },
  { id: 'quote', groep: 'oplevering', titel: 'Vraag om een quote voor je eigen site', tekst: p => `Hoi [naam], ik ben mijn portfolio op ${p.domein || 'mijn site'} aan het bijwerken en zou jouw site er graag bij zetten. Mag ik daar ook een zinnetje van jou bij zetten over hoe je het vond? Bijvoorbeeld wat je fijn vond aan het samenwerken. Je naam en zaak komen erbij, verder niets.` },
  { id: 'footer', groep: 'oplevering', titel: 'Regel voor in je offerte (toestemming voor de footerlink)', tekst: p => `Onderaan de website staat een kleine vermelding "Website door ${p.bedrijf}" met een link naar ${p.domein || 'mijn site'}. Liever niet? Laat het weten, dan haal ik hem weg.` },
  { id: 'footerhtml', groep: 'oplevering', titel: 'De footerlink zelf (HTML voor in de klantsite)', tekst: p => `<p class="made-by" style="font-size:12px;opacity:.7;margin:0">Website door <a href="https://${p.domein || 'wavemarrow.nl'}" rel="noopener">${p.bedrijf}</a></p>` },
  { id: 'verwijs', groep: 'verwijzen', titel: 'Doorverwijsbericht (WhatsApp, 3 tot 4 weken na oplevering)', tekst: p => `Hoi [naam], fijn dat de site goed loopt!\n\nKleine vraag: ken jij ondernemers die ook een (betere) website kunnen gebruiken? Denk aan een buurzaak, leverancier of iemand uit je netwerk.\n\nAls je iemand doorstuurt die klant wordt, krijg jij ${DOORVERWIJS.aanbrenger}, en zij krijgen ${DOORVERWIJS.nieuw}. Ze mogen mijn nummer krijgen of je stuurt ze naar ${p.domein || 'mijn site'}.\n\nGroet,\n${p.eigenaar}` },
  { id: 'kaart', groep: 'verwijzen', titel: 'Doorverwijskaartje (achterkant visitekaartje of los kaartje)', tekst: p => `Doorgestuurd door [naam klant]?\nDan krijg je ${DOORVERWIJS.nieuw}.\n\nEerst een gratis voorbeeld van je site, dan pas beslissen.\n${p.domein || 'wavemarrow.nl'}${p.telefoon ? ' · ' + p.telefoon : ''}` },
  { id: 'bedankt', groep: 'verwijzen', titel: 'Bedankje als iemand je doorverwijst', tekst: p => `Hoi [naam], [nieuwe klant] heeft contact opgenomen via jou. Dank je wel! Wordt het wat, dan regel ik je beloning (${DOORVERWIJS.aanbrenger}). Ik laat het je weten.` },
  { id: 'ig-naam', groep: 'socials', titel: 'Instagram: naam- en gebruikersnaamveld', tekst: p => `Naam: ${p.eigenaar} | Websites voor ondernemers\nGebruikersnaam: @${(p.bedrijf || 'wavemarrow').toLowerCase()} (bezet? dan @${(p.bedrijf || 'wavemarrow').toLowerCase()}.nl)\nCategorie: Webdesigner\nAccounttype: Zakelijk (dan zie je statistieken en kun je een knop "Contact" tonen)` },
  { id: 'ig-bio', groep: 'socials', titel: 'Instagram-bio (onder de 150 tekens)', tekst: p => `Websites voor lokale ondernemers in Zeeland\nEerst een gratis voorbeeld, dan beslissen\nVanaf ${eur(p.pakketten?.[0]?.prijs || 495)}, binnen een week live\nVraag je voorbeeld aan 👇` },
  { id: 'li-kop', groep: 'socials', titel: 'LinkedIn: kopregel en Over-tekst (persoonlijk profiel)', tekst: p => `Kopregel:\nIk bouw websites voor lokale ondernemers | Eigenaar ${p.bedrijf}\n\nOver:\nIk ben ${p.eigenaar} en met ${p.bedrijf} bouw ik snelle, verzorgde websites voor lokale ondernemers: kappers, horeca, winkels en vakmensen. Je spreekt alleen mij, van de eerste schets tot de livegang.\n\nZo werk ik: eerst maak ik gratis een voorbeeld van jouw site. Bevalt het, dan krijg je een vaste prijs en staat hij binnen een week live.\n\n${p.domein || 'wavemarrow.nl'}` }
];

/* Startreeks posts voor de eerste twee weken. De posts met `beeld` hebben al afbeeldingen in de repo. */
const STARTPOSTS = [
  { kanaal: 'instagram', thema: 'Start 1: Kennismaking', beeld: 'wavemarrow-site/instagram/ig-01-kennismaking-1 t/m 6', tekst: p => `Hoi, ik ben ${p.eigenaar} 👋\n\nIk ontwerp en bouw websites en apps voor ondernemers, vanuit Vlissingen. Geen accountmanagers of tussenpersonen: je spreekt mij, van de eerste schets tot de livegang en daarna.\n\nSwipe voor een paar projecten en mijn prijzen →\n\nWil je weten hoe jouw website eruit kan zien? Ik maak eerst een gratis voorbeeld. Stuur me een DM of kijk via de link in mijn bio.\n\n#webdesign #vlissingen #zeeland #websitelatenmaken #ondernemen` },
  { kanaal: 'linkedin', thema: 'Start 2: Ik begin voor mezelf', tekst: p => `Ik ben voor mezelf begonnen met ${p.bedrijf}.\n\nIk bouw websites voor lokale ondernemers. Veel zaken in de buurt hebben geen site, of een site die op de telefoon slecht werkt. Juist daar zoeken hun klanten.\n\nMijn aanpak: eerst maak ik gratis een voorbeeld, zodat je ziet wat je krijgt voordat je iets betaalt. Een site van één pagina staat binnen een week live.\n\nKen jij een ondernemer die hier iets aan heeft? Ik hoor het graag. ${p.domein || ''}` },
  { kanaal: 'instagram', thema: 'Start 3: Tips voor salons', beeld: 'wavemarrow-site/instagram/ig-02-tips-salon-1 t/m 7', tekst: () => `Heb je een kapsalon, barbershop, nagelstudio of beautysalon? Dit zijn de 5 dingen die je website écht nodig heeft 👇\n\n1. Online boeken bij elke prijs\n2. Een duidelijke prijslijst\n3. Bellen en appen met één tik\n4. Openingstijden en route bovenaan\n5. Foto's van je eigen werk\n\nBewaar deze post voor als je aan je website gaat werken 🔖 en tag een salon die dit moet zien.\n\n#kapsalon #nagelstudio #salonwebsite #webdesign #zeeland` },
  { kanaal: 'instagram', thema: 'Start 4: Ontwerpvoorstel We Wok', beeld: 'schermafbeeldingen van de demo (ezsnacks.nl/sites/wewok), bijv. preview-wewok/home.png en werk.png', tekst: () => `Ontwerpvoorstel voor We Wok in Stellendam 🥡\n\nEen website die meteen laat zien wat er op het menu staat, met bestellen en bellen binnen één tik op je telefoon.\n\nZo werk ik altijd: eerst een gratis voorbeeld, zodat je ziet wat je krijgt voordat je iets beslist.\n\nOok benieuwd naar een voorbeeld voor jouw zaak? Stuur een DM of kijk via de link in bio.\n\n#webdesign #horeca #zeeland #websitelatenmaken #portfolio` },
  { kanaal: 'instagram', thema: 'Start 5: Eerst zien, dan beslissen', beeld: 'wavemarrow-site/instagram/ig-04-eerst-zien', tekst: p => `Eerst zien, dan beslissen 👀\n\nVoordat je iets betaalt, maak ik een gratis eerste voorbeeld van je website. Bevalt het? Dan krijg je een vaste prijs, zonder verrassingen.\n\n✔ Vaste template vanaf ${eur(p.pakketten?.[0]?.prijs || 495)}, binnen een week online\n✔ Eigen ontwerp vanaf ${eur(p.pakketten?.[2]?.prijs || 1750)}\n✔ Onderhoud en hosting vanaf ${eur(p.onderhoud || 29)} per maand\n\nStuur me een DM of vraag je voorbeeld aan via de link in bio.\n\n#webdesign #website #ondernemer #zzp #zeeland` },
  { kanaal: 'linkedin', thema: 'Start 6: EZsnacks, mijn eigen platform', tekst: p => `Naast ${p.bedrijf} bouwde ik EZsnacks (ezsnacks.nl), een platform waarmee snackbars online bestellingen ontvangen.\n\nDaar leerde ik vooral één ding: een ondernemer heeft geen tijd voor techniek. Het moet gewoon werken, op de telefoon, zonder gedoe.\n\nDat is precies wat ik nu voor andere lokale zaken doe met hun website. Vragen of benieuwd? Stuur me een bericht.` },
  { kanaal: 'google', thema: 'Start 7: Bedrijfsprofiel-post', tekst: p => `Een website voor je zaak, zonder gedoe. Ik maak eerst gratis een voorbeeld, zodat je ziet wat je krijgt. Bevalt het? Dan staat je site binnen een week live, vanaf ${eur(p.pakketten?.[0]?.prijs || 495)}.\n\nVraag je voorbeeld aan via ${p.domein || 'mijn site'}.` }
];

/* Lokale netwerken op Walcheren. Gecheckt op 8 december 2026; datums kunnen veranderen. */
const NETWERKEN = [
  { naam: 'Vlissingse Bedrijven Club (VBC)', url: 'https://www.vlissingsebedrijvenclub.nl/', wat: 'Ondernemersclub voor bedrijven in Vlissingen (vooral bedrijventerreinen, bedrijven elders in Vlissingen ook welkom). Ledenvergaderingen, bedrijfsbezoeken en informele netwerkbijeenkomsten.', wanneer: 'Nieuwjaarsbijeenkomst vrijdag 8 januari 2027, 15:30 tot 19:30 (voor leden). Mail of je als gast mag komen kijken voor je lid wordt.' },
  { naam: 'MBC Middelburg', url: 'https://mbcmiddelburg.nl/', wat: 'De Middelburgse tegenhanger van de VBC, met ledenbijeenkomsten. Samen met de VBC staan ze op ContactaNL.', wanneer: 'Bekijk de agenda op hun site; de site laadde bij de check niet.' },
  { naam: 'ContactaNL (Zeelandhallen, Goes)', url: 'https://khn.nl/nieuws/netwerkevent-contacta-in-zeelandhallen-in-goed-op-5-6-en-7-november-2024', wat: 'De grote jaarlijkse netwerkbeurs van Zeeland. VBC en MBC hebben er samen het Walcherenplein.', wanneer: 'Elk jaar in november. Ga eerst als bezoeker, met een stapel kaartjes.' },
  { naam: 'Dag van de Ondernemer Vlissingen', url: 'https://khn.nl/nieuws/dag-van-de-ondernemer-2026-een-middag-vol-inspiratie-en-ontmoeting-in-vlissingen', wat: 'Middag van de gemeente Vlissingen, Zeeland Business en Dockwize op de Kenniswerf, voor ondernemers uit heel Zeeland.', wanneer: 'Was op 20 november 2026. Houd de editie van 2027 in de gaten.' },
  { naam: 'BNI', url: 'https://www.google.com/search?q=BNI+chapter+Vlissingen+Middelburg+Goes', wat: 'Vaste doorverwijsclub: elke week ontbijten, één webdesigner per groep. Kost geld en tijd, maar levert vaak doorverwijzingen op.', wanneer: 'Ik kon geen groep op Walcheren bevestigen. Zoek of er een in Vlissingen, Middelburg of Goes is.' }
];

function aanloopHtml() {
  const p = P();
  const tekstBlok = groep => AANLOOP_TEKSTEN.filter(t => t.groep === groep).map(t => `<div class="draft"><div class="draft-head"><span>${esc(t.titel)}</span><button class="btn sm" data-act="copyAanloop" data-id="${esc(t.id)}">${icon('copy')}Kopieer</button></div><div class="draft-body">${esc(t.tekst(p))}</div></div>`).join('');
  const inContent = STARTPOSTS.filter(s => posts().some(x => x.thema === s.thema)).length;
  return `
  <div class="view-head"><div><h1>Klanten naar je toe</h1><p class="lead">Nu ga jij naar klanten toe. Met reviews, doorverwijzingen en zichtbaarheid komen ze over tijd steeds vaker naar jou. Hier staat het plan en alle teksten om te kopiëren.</p></div></div>
  <div class="grid g2">
    <section class="panel"><h3>Wanneer kun je dit verwachten?</h3>
      <p class="small muted" style="margin:6px 0 10px">Een gangbaar verloop voor een lokale webdesigner. Geen garantie: het hangt vooral af van hoeveel tevreden klanten je hebt.</p>
      <ol class="muted" style="margin:0;padding-left:20px;display:grid;gap:6px">
        <li><strong style="color:var(--ink)">Maand 0 tot 3:</strong> langsgaan blijft je hoofdbron. Doel: drie klanten, bij elk de opleverroutine hieronder.</li>
        <li><strong style="color:var(--ink)">Maand 3 tot 6:</strong> de eerste reviews op Google en de eerste doorverwijzing. Socials twee keer per week.</li>
        <li><strong style="color:var(--ink)">Maand 6 tot 12:</strong> geregeld aanvragen via Google, je footerlinks en doorverwijzingen. Langsgaan wordt een aanvulling.</li>
      </ol>
    </section>
    <section class="panel"><h3>Je vaste ritme</h3>
      <ul class="muted" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px">
        <li><strong style="color:var(--ink)">Elke week:</strong> ${num(p.weekdoel, 10)} bedrijven aanspreken, twee posts plaatsen (Instagram of LinkedIn) en één post op je Google Bedrijfsprofiel.</li>
        <li><strong style="color:var(--ink)">Na elke oplevering:</strong> reviewverzoek, footerlink, quote voor je portfolio. Na drie tot vier weken het doorverwijsbericht.</li>
        <li><strong style="color:var(--ink)">Elke maand:</strong> één netwerkmoment, zoals een bijeenkomst van de VBC of MBC.</li>
        <li><strong style="color:var(--ink)">Overal dezelfde link:</strong> zet ${esc(p.domein || 'je site')} in elk profiel. Dat helpt Google ook om te snappen wie ${esc(p.bedrijf)} is.</li>
      </ul>
    </section>
  </div>
  <section class="panel"><div class="panel-head"><h2>1. Na elke oplevering: reviews en zichtbaarheid</h2></div>
    <p class="small muted" style="margin:-4px 0 12px">Reviews op je Bedrijfsprofiel helpen het meest om gevonden te worden op "webdesign Vlissingen". De footerlink op elke klantsite brengt bezoekers en helpt je site in Google. Bij een klant in Leads vind je ook de knoppen "Vraag om een review" en "Vraag om doorverwijzing".</p>
    <div class="grid" style="gap:12px">${tekstBlok('oplevering')}</div>
  </section>
  <section class="panel"><div class="panel-head"><h2>2. Doorverwijzen: je grootste bron</h2></div>
    <p class="small muted" style="margin:-4px 0 12px">Voorstel voor de beloning: de klant die iemand aanbrengt krijgt ${esc(DOORVERWIJS.aanbrenger)}; de nieuwe klant krijgt ${esc(DOORVERWIJS.nieuw)}. Pas het aan als je iets anders wilt, maar houd het simpel en zeg het altijd erbij.</p>
    <div class="grid" style="gap:12px">${tekstBlok('verwijzen')}</div>
  </section>
  <section class="panel"><div class="panel-head"><h2>3. Socials opzetten</h2></div>
    <p class="small muted" style="margin:-4px 0 12px">Begin met Instagram (ondernemers kijken daar naar werk) en je persoonlijke LinkedIn-profiel (andere ondernemers en je netwerk). Een LinkedIn-bedrijfspagina kan later. Stuur me de links als ze klaar zijn, dan koppel ik ze aan je site voor Google.</p>
    <div class="grid" style="gap:12px">${tekstBlok('socials')}</div>
  </section>
  <section class="panel"><div class="panel-head"><h2>4. De eerste twee weken posts</h2>${inContent === STARTPOSTS.length ? `<a class="btn" href="#content">${icon('check')}Alle ${STARTPOSTS.length} staan in Content</a>` : `<button class="btn primary" data-act="aanloopToContent">${icon('plus')}${inContent ? `Zet de rest in Content (${inContent}/${STARTPOSTS.length} staan er al)` : `Zet alle ${STARTPOSTS.length} in Content`}</button>`}</div>
    <p class="small muted" style="margin:-4px 0 12px">Ongeveer om de twee dagen een post. Voor vier ervan liggen de beelden al klaar. De oude post over Vertigo zit er bewust niet in, omdat Vertigo geen klant is.</p>
    <ol style="margin:0;padding-left:20px;display:grid;gap:6px">${STARTPOSTS.map(s => `<li><strong>${esc(s.thema.replace(/^Start \d+: /, ''))}</strong> <span class="pill">${esc(KANALEN[s.kanaal])}</span>${s.beeld ? `<br><span class="small muted">Beeld: ${esc(s.beeld)}</span>` : ''}</li>`).join('')}</ol>
  </section>
  <section class="panel"><div class="panel-head"><h2>5. Lokale netwerken</h2><span class="small muted">gecheckt 8 dec 2026</span></div>
    <div class="grid" style="gap:12px">${NETWERKEN.map(n => `<div><strong><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.naam)}</a></strong><p class="small muted" style="margin:2px 0 0">${esc(n.wat)}</p><p class="small" style="margin:2px 0 0">${esc(n.wanneer)}</p></div>`).join('')}</div>
  </section>`;
}

function referralText(l) {
  const p = P();
  const wie = l.contactpersoon || l.naam;
  return AANLOOP_TEKSTEN.find(t => t.id === 'verwijs').tekst(p).replace('[naam]', wie);
}
