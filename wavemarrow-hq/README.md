# Wavemarrow HQ

Het hoofdkwartier van **Wavemarrow** (webdesign voor lokale ondernemers), met een AI-cofounder in de stijl van Polsia: elke dag plant hij met je mee, voert hij zijn eigen taken uit en houdt hij het bedrijf bij. Jij doet waar een mens voor nodig is: aanspreken, gesprekken voeren en opleveren.

## Wat erin zit

| Scherm | Wat het doet |
| --- | --- |
| **Vandaag** | "Start werkdag": de cofounder leest de stand, schrijft een briefing, plant taken voor jou en zichzelf, en voert zijn eigen taken direct uit (pitches, demo-sites, content, advies). KPI's, opvolgingen, pijplijn, activiteit en zes afdelingen (CEO, Sales, Studio, Marketing, Financiën, Operations). |
| **Cofounder** | Chat met een zakenpartner die het hele bedrijf kent. Hij kan leads en taken toevoegen, fases wijzigen en notities maken. |
| **Leads** | Kanban van Gevonden tot Klant, kans-score, Leadfinder (Google Maps-zoeklinks per branche), lijst plakken (Claude haalt de bedrijven eruit), per lead een pitch (langsgaan, DM, e-mail), logboek en volgende stap. |
| **Studio** | Demo-sites per lead, gebouwd door **Claude Code**: HQ zet de opdracht klaar en "Start in Claude Code" opent claude.ai/code met de opdracht en deze repo al ingevuld. Claude Code bouwt de site in `demos/<slug>/` en opent een PR; na het mergen staat hij live op GitHub Pages en zie je hem in HQ. Een snelle schets in HQ zelf (of een sjabloon) kan nog als tweede optie. |
| **Content** | Een crew van vier agents: de ideeënzoeker kiest nieuwe invalshoeken, de schrijver maakt posts en een reel-script, en de factchecker legt elke bewering naast de gegevens in HQ (niet naast internet). De vormgever maakt er PNG-slides en een bewegende reelvideo (mp4, zonder geluid) van: Claude kiest de woorden uit de gecontroleerde tekst, HQ tekent ze zelf in de huisstijl (`js/04d-vormgever.js`). Wat jij nog moet bevestigen staat bij de post. Status idee / klaar / geplaatst. |
| **Financiën** | Offertes met nummering en btw/KOR, statussen (akkoord maakt de lead klant), omzet per week tegen het weekdoel, rekenhulp en pakketten. |
| **Groeiplan** | Vijf fases van fundament tot opschalen; cijfermatige mijlpalen vinken zichzelf af. Strategisch memo van de CEO-agent. |
| **Instellingen** | Bedrijfsgegevens, prijzen, doelen, autonomie, back-up en terugzetten. |

Het **startpakket** zet het plan uit het oorspronkelijke plan erin: Kapper Vertigo als eerste lead, de volgende stappen (domein, KVK, visitekaartjes, leadlijst, 10 bedrijven per week) en een demo-site voor Vertigo als eerste taak van de cofounder.

## Waar het draait

- **Als Claude-artifact** (aanbevolen): AI via je eigen Claude-account (`sample`), gegevens gedeeld opgeslagen in Claude (`db`).
- **Los in de browser** (GitHub Pages of `index.html` openen): gegevens in localStorage; AI met een eigen Anthropic API-sleutel bij Instellingen (blijft in je browser).
- **Zonder AI**: alles werkt met sjablonen en vaste regels.

## Bouwen

De bron staat in `app.html` (opmaak) en `js/*.js` (logica, in volgorde samengevoegd):

```
./build.sh   # maakt index.html (losse pagina) en dist/artifact.html (artifact-versie)
```

`index.html` is een bouwresultaat; pas `app.html` of `js/` aan en bouw opnieuw.
