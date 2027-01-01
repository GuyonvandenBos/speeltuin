# ETS2-kaart

Laat zien welke wegen je in Euro Truck Simulator 2 nog mist, zodat je de kaart op 100% krijgt. Rood heb je nog niet ontdekt, groen heb je vandaag ontdekt, grijs had je al. De kaart werkt zichzelf bij als het spel opslaat.

## Starten

Je hebt Windows, het spel via Steam en [Node.js](https://nodejs.org) 20 of nieuwer nodig.

Dubbelklik op `start.bat`, of maak er een programma van met het commando bovenaan `start.cs`. Dan krijg je `ETS2-kaart.exe`, dat hetzelfde doet. De kaart opent in je browser op `http://localhost:2319`. De eerste keer, en na een update van het spel, duurt het lezen van de kaart ongeveer een minuut. Laat het zwarte venster open zolang je de kaart gebruikt.

Vindt hij het spel of je saves niet? Start dan zelf:

```
node server.js --spel="D:\SteamLibrary\steamapps\common\Euro Truck Simulator 2" --saves="C:\pad\naar\profiles"
```

## Op je telefoon

Klik in de kaart op **Op je telefoon** en scan de code. Je krijgt een grote kaart die met je meedraait, je snelheid, de limiet en je brandstof, en een Nederlandse stem.

- **Zoek onontdekte wegen** maakt een rondje langs wegen die je nog mist. Het wordt vanzelf langer zolang je rijdt.
- Tik op de kaart om ergens heen te gaan: **Snelste**, of **Onontdekt** als je onderweg onontdekte wegen wilt meepakken.
- Wat je rijdt wordt meteen groen, ook voordat het spel opslaat. Het spel telt ook mee wat je op korte afstand passeert; de dash rekent met 150 meter. Telt iets na het opslaan toch niet mee, dan wordt het weer rood en stuurt hij je er alsnog overheen.
- Neem je een lading aan, dan begint de route vanzelf, ook met de boot of de trein. Ben je al onderweg langs onontdekte wegen, dan gaat dat voor en verschijnt je lading als knop zodra je stopt.
- Onder de aanwijzing zie je de rijstroken van het volgende kruispunt; de blauwe moet je hebben. Mag elke strook, dan staat er niets.
- De knop met de pomp laat de dichtstbijzijnde tankstations en rustplaatsen zien, gerekend over de weg en in je rijrichting. Op de kaart zijn het de icoontjes T en P, als je genoeg inzoomt. Zo'n stop is een tussenstop: daarna gaat hij vanzelf verder met je lading, rondje of bestemming.
- De knop met het luidsprekertje wisselt tussen een Nederlandse stem, een Engelse stem en stil.

Eenmalig nodig:

1. De telemetrieplugin [scs-telemetry](https://github.com/RenCloud/scs-sdk-plugin) in `bin/win_x64/plugins` van het spel. ETS2LA zet hem daar ook neer.
2. Het doorgeefluik op Cloudflare (gratis): `cd brug` en `npx wrangler deploy`. Je krijgt een adres.
3. `node tools/koppel.js https://ets2-brug.<naam>.workers.dev`. Dit maakt een geheim token op je pc en laat de vingerafdruk ervan zien. Zet die vingerafdruk in Cloudflare met `npx wrangler secret put TOKEN_HASH`.

Uitproberen zonder het spel: `node server.js --proef=-32900,-7600` laat een nagemaakte truck rijden.

De rijstroken komen uit de rijlijnen van het spel zelf. Op een rotonde kan dat de buitenste strook zijn, ook als je driekwart rond moet.

## Goed om te weten

- **Hij leest alleen.** Aan je saves en het spel verandert niets. De uitgelezen kaart en het begin van je dag staan in de map `gegevens`. Die mag je weggooien, maar dan moet je je telefoon opnieuw koppelen. Deel die map niet.
- **Alles blijft op je pc.** De server is alleen vanaf deze computer te bereiken. Gebruik je je telefoon, dan gaan de gegevens versleuteld via je eigen Cloudflare-account. De sleutel zit in de QR-code, dus Cloudflare kan niets lezen. Deel de code niet.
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
| `lib/ppd.js`, `lib/vorm.js`, `brug/public/tekening.js` | tekenen bochten, kruispunten en terreinen zoals het spel dat doet |
| `lib/land.js` | deelt wegen in bij een land |
| `lib/route.js`, `lib/gids.js` | rekenen routes uit en bepalen wat de stem zegt |
| `lib/telemetrie.js`, `lib/dash.js` | volgen je truck |
| `lib/brug.js`, `brug/` | de versleutelde verbinding en het telefoonscherm |
| `server.js` | de kaart en je stand voor de browser |
| `public/` | de pagina zelf |

De kaartbestanden hebben geen openbare beschrijving. `lib/wegen.js` herkent onderdelen daarom aan hun vaste vorm. Na een grote update van het spel kan dat aanpassing nodig hebben.

Testen kan zonder het spel: `node --test tools/*.test.js`. Landgrenzen: [Natural Earth](https://www.naturalearthdata.com) (publiek domein); opnieuw maken met `tools/maak-europa.mjs`.
