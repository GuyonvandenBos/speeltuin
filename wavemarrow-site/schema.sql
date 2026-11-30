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
