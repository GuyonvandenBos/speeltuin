-- Aanvragen via het contactformulier op wavemarrow.nl.
-- status: 'nieuw' tot Wavemarrow HQ de aanvraag heeft opgehaald, daarna 'in-hq'.
CREATE TABLE IF NOT EXISTS aanvragen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  naam TEXT NOT NULL,
  email TEXT NOT NULL,
  telefoon TEXT,
  bedrijf TEXT,
  soort TEXT NOT NULL,
  budget TEXT NOT NULL,
  bericht TEXT NOT NULL,
  pagina TEXT,
  ip_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'nieuw',
  imported_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_aanvragen_status ON aanvragen (status);
CREATE INDEX IF NOT EXISTS idx_aanvragen_ip ON aanvragen (ip_hash, created_at);

-- Offertes die een klant online kan accepteren via https://wavemarrow.nl/akkoord/<token>.
-- Wavemarrow HQ zet ze hier neer (via de Cloudflare-connector) en leest de status terug.
-- data: JSON-momentopname van de offerte (afzender, klant, regels, voorwaarden), zodat latere
-- wijzigingen in HQ niets veranderen aan wat de klant heeft geaccepteerd.
-- status: 'open' -> 'akkoord' (klant) of 'ingetrokken' (Wavemarrow).
CREATE TABLE IF NOT EXISTS offertes (
  token TEXT PRIMARY KEY,
  nummer TEXT NOT NULL,
  created_at TEXT NOT NULL,
  klant TEXT NOT NULL,
  data TEXT NOT NULL,
  geldig_tot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  akkoord_naam TEXT,
  akkoord_at TEXT,
  akkoord_ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_offertes_status ON offertes (status);
