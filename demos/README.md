# Demo-sites voor leads

Hier bouwt Claude Code de demo-sites die Wavemarrow HQ (Studio) aanvraagt. Elke demo is een losse, statische site die na het mergen live staat op GitHub Pages:

```
demos/<slug>/index.html  ->  https://guyonvandenbos.github.io/speeltuin/demos/<slug>/
```

HQ geeft de slug en de gegevens van de lead mee in de opdracht. Bouw precies in die map.

## Afspraken voor Claude Code

- **Statisch.** HTML en CSS, eventueel een klein beetje vanilla JS. Geen build-stap, geen frameworks, geen trackers. Alles werkt door `index.html` te openen.
- **Alles in de map.** Eigen afbeeldingen, iconen en fonts in `demos/<slug>/`. Geen foto's van het bedrijf zelf overnemen zonder toestemming; gebruik vormen, kleurvlakken of eigen SVG's. Google Fonts via `<link>` mag.
- **Mobiel eerst.** De demo wordt vooral op een telefoon getoond tijdens een gesprek. Test op 390 px breed en op desktop.
- **Nederlands**, `lang="nl"`, je-vorm, helder en zonder verkooppraat. Goede contrasten en echte knoppen (`tel:`, `mailto:`, boekingslink).
- **Secties**: header met naam en hoofdknop, hero met sterke kop, diensten, over ons, openingstijden, contact met grote bel- of boekknop, footer.
- **Geen verzonnen feiten.** Geen reviews, klantaantallen, jaartallen, prijzen of awards. Wat je online vindt (Google Maps, socials, huidige site) mag je gebruiken; wat ontbreekt zet je tussen `[vierkante haken]`.
- **Footer** bevat letterlijk: "Voorbeeldontwerp door Wavemarrow. Teksten en foto's vullen we samen met jou in."
- Zet `<meta name="robots" content="noindex">` in de `<head>`: demo's horen niet in Google.
- Maak een screenshot (telefoon en desktop) om je werk te controleren voordat je klaar bent.
- **Werk op een eigen branch en open een draft-PR** met de live-URL in de beschrijving. Niet zelf mergen: Guyon bekijkt en merget.
- Raak niets buiten `demos/<slug>/` aan.
