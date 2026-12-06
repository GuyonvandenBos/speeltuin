# Wavemarrow-website

De website van Wavemarrow, live op **wavemarrow.nl** (Nederlands) en **wavemarrow.com** (Engels). Eén Cloudflare Worker levert beide sites uit; `www.` stuurt door naar het kale domein.

## Wat de site doet

- **Pagina's (NL):** home, werk, prijzen, contact, voorwaarden, privacy, plus vindbaarheidspagina's voor Vlissingen (`/website-laten-maken-vlissingen/`), kappers en salons, en klus- en schildersbedrijven.
- **Pagina's (EN):** home, work, pricing, contact, terms, privacy. Nederlandse paden op wavemarrow.com (zoals `/prijzen/`) sturen door naar hun Engelse tegenhanger.
- **Contactformulier** (`POST /api/aanvraag`): controleert de invoer, Cloudflare Turnstile en een limiet van 5 aanvragen per uur per IP, slaat de aanvraag op in D1 (tabel `aanvragen`) en stuurt een mail naar `wavemarrow@outlook.com`. Wavemarrow HQ haalt nieuwe aanvragen uit D1.
- **Offertes online accepteren:** HQ zet een offerte in D1 (tabel `offertes`). De klant opent `wavemarrow.nl/akkoord/<token>` (Engels: `wavemarrow.com/accept/<token>`) en geeft akkoord met naam en vinkje (`POST /api/akkoord`). Naam, tijdstip en een versleutelde IP-code worden vastgelegd en er gaat een mail uit. Deze pagina's krijgen `noindex` en `no-store`.
- **Cookiemelding en Google Ads** (`src/static/assets/consent.js`): de Google Ads-tag (AW-18607322468) laadt pas na "Accepteren". Na "Weigeren" of zonder keuze gaat er niets naar Google. Via "Cookie-instellingen" in de footer kan de bezoeker de keuze wijzigen; intrekken wist de Google-cookies. Een conversie wordt alleen gemeten na een geslaagde aanvraag en met toestemming. Op offertepagina's staan geen banner en geen tag.
- **Bedrijfsgegevens:** KVK- en btw-nummer staan klein in de footer, de voorwaarden en de privacyverklaring. Ze staan niet in deze code: de Worker vult de plaatshouders `__WM_KVK__` en `__WM_BTW__` in vanuit Cloudflare-geheimen.

## Mappen

| Map / bestand | Inhoud |
| --- | --- |
| `build.py`, `build_en.py` | Bouwen alle pagina's (NL en EN) naar `dist/public` en bundelen ze in `worker/files.gen.js` |
| `worker/index.js` | De Worker: uitleveren, doorsturen, beveiligingsheaders, formulier en offertes |
| `schema.sql` | D1-tabellen `aanvragen` en `offertes` |
| `src/static/` | Lettertypes (Space Grotesk, Inter, SIL OFL), afbeeldingen, `site.css`, `site.js`, `consent.js`, iconen |
| `tools/` | `test-site.js` en `test-akkoord.js` (Playwright-tests), `brand.js` (iconen en og.png), `indexnow.sh` |
| `google-ads/` | Afbeeldingen, logo's, video's (16:9 en 9:16) en teksten voor Google Ads |
| `google-profiel/` | Foto's, logo, omslag en updates voor het Google Bedrijfsprofiel |
| `instagram/` | Instagram-posts met bijschriften (NL en EN) |
| `visitekaartje/` | Drukklare PDF van het visitekaartje |

## Instellingen in Cloudflare

`wrangler.jsonc` bevat de D1-database `wavemarrow`, de `send_email`-binding `NOTIFY` en `NOTIFY_TO`. De geheimen zet je met `npx wrangler secret put <NAAM>`:

- `TURNSTILE_SECRET`: geheime sleutel van Turnstile
- `IP_SALT`: zout voor de versleutelde IP-codes
- `KVK` en `BTW_ID`: de bedrijfsgegevens die op de site verschijnen

Nieuwe database? Maak de tabellen met `npx wrangler d1 execute wavemarrow --remote --file schema.sql`.

## Lokaal werken

```bash
npm install
LOKAAL=1 python3 build.py        # bouwt met de Turnstile-testsleutel
npx wrangler d1 execute wavemarrow --local --file schema.sql
npm run dev                      # http://127.0.0.1:8787 (NL) en http://en.localhost:8787 (EN)
```

Geheimen voor lokaal gebruik horen in `.dev.vars` (staat niet in git).

## Testen

```bash
BASE=http://127.0.0.1:8787 node tools/test-site.js                 # NL, lokaal
BASE=http://en.localhost:8787 node tools/test-site.js              # EN, lokaal
LIVE=1 BASE=https://wavemarrow.nl node tools/test-site.js          # NL, live (ook doorverwijzingen)
LIVE=1 BASE=https://wavemarrow.com node tools/test-site.js         # EN, live
BASE=http://127.0.0.1:8787 node tools/test-akkoord.js              # offerte-akkoord, lokaal
```

`test-akkoord.js` verwacht testoffertes in de lokale D1 met de tokens `tokOPEN_…` (open), `tokOLD_…` (verlopen) en `tokGONE_…` (ingetrokken); de verwachte inhoud staat in het testbestand.

## Deployen

```bash
CLOUDFLARE_API_TOKEN=... ./deploy.sh    # bouwt en draait wrangler deploy
./tools/indexnow.sh                     # meldt de pagina's aan bij IndexNow
```
