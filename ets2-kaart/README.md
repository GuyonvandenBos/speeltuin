# ETS2-kaart

Laat zien welke wegen je in Euro Truck Simulator 2 nog mist, zodat je de kaart op 100% krijgt. Rood heb je nog niet gehad, groen heb je vandaag ontdekt, grijs had je al. De kaart werkt zichzelf bij als het spel opslaat.

## Starten

Je hebt Windows, het spel via Steam en [Node.js](https://nodejs.org) 20 of nieuwer nodig.

Dubbelklik op `start.bat`. De kaart opent in je browser op `http://localhost:2319`. De eerste keer, en na een update van het spel, duurt het lezen van de kaart ongeveer een minuut. Laat het zwarte venster open zolang je de kaart gebruikt.

Vindt hij het spel of je saves niet? Start dan zelf:

```
node server.js --spel="D:\SteamLibrary\steamapps\common\Euro Truck Simulator 2" --saves="C:\pad\naar\profiles"
```

## Goed om te weten

- **Hij leest alleen.** Aan je saves en het spel verandert niets. De uitgelezen kaart en het begin van je dag staan in `%LOCALAPPDATA%\ets2-kaart`; die map mag je altijd weggooien.
- **Alles blijft op je pc.** De server is alleen vanaf deze computer te bereiken en stuurt niets door.
- **Het grote percentage komt uit je save** en is dus hetzelfde als in het spel. De percentages per land zijn een schatting: ze tellen de lengte van de wegen, en bij een grens kan een weg bij het buurland terechtkomen.
- **Kaartmods zoals ProMods zitten er niet in.** Bij een profiel met zo'n mod klopt de kaart niet.
- Een dag loopt tot 4 uur 's nachts.

## Hoe het werkt

| Bestand | Wat het doet |
| --- | --- |
| `lib/scs.js` | leest de archieven van het spel (HashFS v2) |
| `lib/wegen.js` | haalt wegen, kruispunten en steden uit de kaart |
| `lib/save.js` | leest de ontdekte wegen uit je save |
| `lib/zoek.js` | vindt Steam, het spel en je profielen |
| `lib/land.js` | deelt wegen in bij een land |
| `server.js` | de kaart en je stand voor de browser |
| `public/` | de pagina zelf |

De kaartbestanden hebben geen openbare beschrijving. `lib/wegen.js` herkent onderdelen daarom aan hun vaste vorm. Na een grote update van het spel kan dat aanpassing nodig hebben.

Testen kan zonder het spel: `node --test tools/test.js`. Landgrenzen: [Natural Earth](https://www.naturalearthdata.com) (publiek domein); opnieuw maken met `tools/maak-europa.mjs`.
