# IJzer

Workout-tracker als installeerbare web-app (PWA), live op **https://ijzer.guyonvdbos.workers.dev**.
Log je oefeningen, gewichten en herhalingen, plan je trainingsdagen, en krijg op die dagen automatisch
een pushmelding met een motivatiebericht.

## Wat de app doet

- **Trainen:** start een lege training of een schema uit je programma (of een eigen schema). Per oefening sets met kg en herhalingen (of seconden bij bijvoorbeeld plank, of extra kg bij pull-ups en dips). Wat je vorige keer deed staat ernaast; tik op het vinkje en lege velden nemen de suggestie over. Opwarmsets, notities, sets dupliceren, oefeningen verplaatsen of vervangen. Een lopende training overleeft herladen en het scherm blijft aan.
- **Gewicht bij je reps:** elk schema onthoudt per oefening het gewicht dat je de laatste keer gebruikte (de zwaarste werkset). Je ziet het naast sets × reps op Vandaag en bij Schema's, en het staat als suggestie klaar in je volgende training. Bij een oefening die je nog niet gedaan hebt, vul je het gewicht zelf in bij het schema. In de oefeningenlijst zie je per oefening je laatste set (bijv. "laatst 60 kg × 10").
- **Rusttimer:** start automatisch na een set, met −15/+15, geluid en trillen.
- **Records:** zwaarste gewicht, geschatte 1RM (Epley), meeste volume, meeste herhalingen, langste tijd. Een trofee verschijnt zodra je tijdens de training een record zet; na afloop zie je een overzicht.
- **Historie:** kalender per maand, trainingen per week tegenover je weekdoel, elke training terug te kijken, te bewerken, te herhalen of te verwijderen.
- **Oefeningen:** 72 standaardoefeningen in het Nederlands per spiergroep, eigen oefeningen toevoegen. Per oefening je records, een grafiek van je verloop (1RM, zwaarste set of volume) en alle sets.
- **Schijvencalculator:** welke schijven per kant voor een gewicht.
- **Planning en meldingen:** kies per weekdag of je traint, hoe laat en welk schema. Op die dag krijg je een herinnering (standaard om 08:00, met schema en tijd) en vlak voor de training een motivatiebericht (standaard een uur ervoor). Heb je die dag al getraind, dan komen er geen meldingen meer.
- **Motivatie:** 200 verschillende berichten die rouleren als een geschud kaartspel: je krijgt pas een bericht opnieuw als ze allemaal een keer langs zijn geweest. Op een trainingsdag staat het bericht van de dag ook bovenaan in de app.
- **Data:** alles staat op je toestel. Export als JSON of CSV (voor Excel), import van JSON, en optioneel een reservekopie in de cloud die je met je sync-code op een nieuw toestel terugzet.
- **Offline:** werkt zonder internet (behalve meldingen en reservekopie).

## Programma

De app start met dit programma (in `public/js/store.js`, `PROGRAMMA`), gekoppeld aan de dagen, telkens om 22:00:

| Dag | Schema | Oefeningen |
| --- | --- | --- |
| Zondag | Full body A | Leg press 3×10, lat pulldown 3×10, chest press (licht, of incline push-ups) 3×10, seated cable row 3×10, plank 3×30 s |
| Maandag | Benen | Leg press 3×10, Roemeense deadlift (lichte dumbbells) 3×10, walking lunges 3×10 per been, leg curl 3×12, calf raises 3×15 |
| Dinsdag | Rug en armen | Seated cable row 3×10, lat pulldown 3×10, face pulls 3×15, dumbbell curl 3×12, triceps pushdown 3×12 |
| Donderdag | Full body B | Leg press 3×10, chest press (licht) 3×10, dumbbell row 3×10 per arm, shoulder press (zittend, licht) 3×10, dead bug 3×10 |

Goblet squats zijn vervangen door leg press. Op een toestel dat de app al eerder had, wordt het programma eenmalig geladen: de oude voorbeeldschema's (Push, Pull, Benen) verdwijnen als je er nog niet mee getraind hebt, en eigen schema's, dagen en tijden blijven staan.

## Installeren op je telefoon

- **iPhone (iOS 16.4 of nieuwer):** open de link in Safari, tik op Deel en dan op *Zet op beginscherm*. Open IJzer vanaf je beginscherm en zet meldingen aan bij Planning. Meldingen werken op iPhone alleen zo.
- **Android:** open de link in Chrome en kies *Installeren* (of *Toevoegen aan startscherm*). Zet meldingen aan bij Planning.

## Hoe de meldingen werken

De Worker draait elke 5 minuten (cron). Voor elk aangemeld toestel kijkt hij in de tijdzone van dat toestel of er een melding aan de beurt is, en stuurt die via Web Push (VAPID, versleuteld volgens RFC 8291, zonder externe bibliotheken). Een gemiste tick wordt tot 2 uur later ingehaald; dezelfde melding gaat nooit twee keer op een dag. Verlopen abonnementen worden opgeruimd.

## Mappen

| Map / bestand | Inhoud |
| --- | --- |
| `public/` | De app: `index.html`, `app.css`, `sw.js` (offline en pushmeldingen), `manifest.webmanifest`, `icons/` |
| `public/js/app.js` | Alle schermen, acties en de rusttimer |
| `public/js/store.js` | Data in localStorage, standaardoefeningen en -schema's |
| `public/js/stats.js` | Records, 1RM, volume, weken, streaks, schijven |
| `public/js/charts.js` | SVG-grafieken met tooltip |
| `public/js/sync.js` | Meldingen aanzetten, planning naar de server, reservekopie |
| `public/js/messages.js` | De 200 motivatieberichten en titels (gedeeld door app en Worker) |
| `worker/index.js` | De Worker: bestanden uitleveren, API, cron |
| `worker/push.js` | Web Push: VAPID en aes128gcm-versleuteling |
| `tools/` | Build, tests, iconen, VAPID-sleutels |

## Opslag op de server

Workers KV (binding `KV`): `dev:<hash>` per toestel (planning, tijdzone, push-abonnement, welke meldingen al verstuurd zijn) en `bak:<hash>` per reservekopie. Een toestel identificeert zich met een willekeurige sleutel; de server bewaart daarvan alleen de SHA-256-hash. Trainingsdata staat alleen op de server als je zelf een reservekopie maakt.

## Instellingen in Cloudflare

- `wrangler.jsonc`: KV-namespace, cron `*/5 * * * *`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`.
- Secret `VAPID_PRIVATE_JWK`: de privésleutel bij `VAPID_PUBLIC_KEY` (JWK als JSON). Nieuw paar maken met `node tools/vapid.js`; daarna moet elk toestel meldingen opnieuw aanzetten.

## Lokaal werken en testen

```bash
npm install
echo "DEV=1" > .dev.vars                      # plus VAPID_PRIVATE_JWK='{...}' voor pushtests
npm run dev                                  # http://127.0.0.1:8788
npm test                                     # versleuteling, VAPID, planning, berichten
node tools/test-push-e2e.js                  # pushketen met nep-pushdienst (vereist DEV=1)
node tools/test-app.js                       # hele app in Chromium (telefoonformaat)
BASE=https://ijzer.guyonvdbos.workers.dev node tools/test-app.js   # live
```

## Deployen

```bash
CLOUDFLARE_API_TOKEN=... ./deploy.sh         # test, bundelt public/ en draait wrangler deploy
```
