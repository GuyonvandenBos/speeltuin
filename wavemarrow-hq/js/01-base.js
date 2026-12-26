'use strict';
/* Wavemarrow HQ — het hoofdkwartier van Wavemarrow met een AI-cofounder.
   Werkt in drie omgevingen:
   1. Als Claude-artifact: AI via de `sample`-capability, gegevens in de gedeelde `db`.
   2. Los in de browser (GitHub Pages): gegevens in localStorage, AI met een eigen Anthropic API-sleutel.
   3. Zonder AI: alle functies vallen terug op sjablonen en vaste regels. */

/* ================================================================== */
/* Hulpfuncties                                                        */
/* ================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clip = (s, n) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => dstr(new Date());
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
const weekStart = (s = today()) => { const d = parseD(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dstr(d); };
const monthKey = (s = today()) => String(s).slice(0, 7);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const fmtDate = s => (isDate(s) ? parseD(s).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : '');
const fmtDateLong = s => (isDate(s) ? parseD(s).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const fmtTime = t => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
const eur = n => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(n) || 0);
const eur2 = n => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);
const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : d; };
const safeUrl = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch { /* niets */ } };
const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

const ICONS = {
  vandaag: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cofounder: '<path d="M4 5h16v11H8l-4 4z"/><path d="M12 8v5M9.5 10.5h5"/>',
  leads: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
  studio: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  content: '<path d="M4 10v4h3l6 4V6l-6 4z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  financien: '<path d="M17 6.5A6 6 0 1 0 17 17.5"/><path d="M4 10.5h9M4 13.5h9"/>',
  groeiplan: '<path d="M4 19l5-6 4 3 7-9"/><path d="M15 7h5v5"/>',
  instellingen: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  map: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  inbox: '<path d="M4 13l3-8h10l3 8v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>'
};
const icon = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ================================================================== */
/* Vaste gegevens van het bedrijf                                      */
/* ================================================================== */
const FASES = [
  { id: 'gevonden', naam: 'Gevonden' },
  { id: 'benaderd', naam: 'Aangesproken' },
  { id: 'gesprek', naam: 'In gesprek' },
  { id: 'offerte', naam: 'Offerte' },
  { id: 'klant', naam: 'Klant' },
  { id: 'afgewezen', naam: 'Afgewezen' }
];
const FASE_NAAM = Object.fromEntries(FASES.map(f => [f.id, f.naam]));
const ACTIEF = ['gevonden', 'benaderd', 'gesprek', 'offerte'];
const WEBSTATUS = {
  onbekend: 'Nog niet bekeken',
  geen: 'Geen website',
  facebook: 'Alleen social media',
  slecht: 'Verouderde website',
  ok: 'Goede website'
};
/* Hoe benader je een lead: langsgaan bij een zaak, of vanuit huis (zzp'er op een woonadres) */
const CONTACT = {
  pand: 'Langsgaan',
  thuis: 'Vanuit huis',
  onbekend: 'Nog niet bekeken'
};
const CONTACT_UITLEG = {
  pand: 'Zaak met een winkel of bedrijfspand: loop binnen met een demo op je telefoon.',
  thuis: 'Woonadres of geen adres: niet aanbellen, maar bellen, mailen of een DM sturen.',
  onbekend: 'Nog niet gecheckt of dit een zaak of een woonadres is.'
};
const BRANCHES = [
  { id: 'kapper', naam: 'Kapper / barbier', zoek: 'kapper' },
  { id: 'beauty', naam: 'Nagel- of schoonheidssalon', zoek: 'nagelstudio' },
  { id: 'schilder', naam: 'Schildersbedrijf', zoek: 'schildersbedrijf' },
  { id: 'klus', naam: 'Klusbedrijf / aannemer', zoek: 'klusbedrijf' },
  { id: 'horeca', naam: 'Café / restaurant', zoek: 'café' },
  { id: 'garage', naam: 'Garage / autobedrijf', zoek: 'garage' },
  { id: 'overig', naam: 'Overig', zoek: '' }
];
const BRANCHE_NAAM = Object.fromEntries(BRANCHES.map(b => [b.id, b.naam]));
const AFDELINGEN = {
  ceo: { naam: 'CEO', rol: 'Strategie en prioriteiten', letter: 'C' },
  sales: { naam: 'Sales', rol: 'Leads en pitches', letter: 'S' },
  studio: { naam: 'Studio', rol: 'Demo-sites bouwen', letter: 'W' },
  marketing: { naam: 'Marketing', rol: 'Content en zichtbaarheid', letter: 'M' },
  financien: { naam: 'Financiën', rol: 'Offertes en omzet', letter: '€' },
  ops: { naam: 'Operations', rol: 'Administratie en planning', letter: 'O' }
};
const AI_TYPES = ['pitch', 'demo', 'post', 'advies'];
const KANALEN = { instagram: 'Instagram', linkedin: 'LinkedIn', google: 'Google Bedrijfsprofiel' };

const DEFAULT_PROFILE = {
  id: 'profile',
  bedrijf: 'Wavemarrow',
  eigenaar: 'Guyon',
  achternaam: '',
  slogan: 'Websites voor ondernemers',
  propositie: 'Ik bouw snelle, verzorgde websites voor lokale ondernemers, zodat klanten ze online vinden en makkelijk contact opnemen of boeken. Ik regel alles, zonder gedoe.',
  doelgroep: 'Lokale ondernemers zonder (goede) website: kappers, nagelstudio\'s, schilders, klusbedrijven, cafés en garages.',
  werkgebied: '',
  telefoon: '',
  email: '',
  domein: 'wavemarrow.nl',
  kvk: '',
  adres: '',
  btwnummer: '',
  reviewLink: 'https://search.google.com/local/writereview?placeid=ChIJGXhIXEMoxAoR8atzuWx9jfg',
  btwStatus: 'excl',
  weekdoel: 10,
  conversie: 10,
  doelPerMaand: 4,
  autonomie: 'uitvoeren',
  onderhoud: 29,
  voorwaarden: 'Na akkoord plannen we een korte intake. Binnen een week staat er een eerste versie; daarna verwerk ik je feedback en gaat de site live. Betaling: 50% bij akkoord, 50% bij oplevering. Onderhoud is maandelijks opzegbaar.',
  pakketten: [
    { id: 'start', naam: 'Start', prijs: 495, omschrijving: 'Template-site van één pagina: wie je bent, wat je doet, openingstijden, contact en route. Mobielvriendelijk en binnen een week live.' },
    { id: 'groei', naam: 'Groei', prijs: 995, omschrijving: 'Template-site tot 5 pagina\'s, koppeling met je boekingssysteem of WhatsApp en basis-vindbaarheid in Google.' },
    { id: 'eigen', naam: 'Eigen ontwerp', prijs: 1750, omschrijving: 'Vanaf-prijs. Volledig eigen ontwerp op maat, Google Bedrijfsprofiel ingericht en een uur uitleg.' }
  ]
};

/* Engelse teksten voor offertes aan internationale klanten (wavemarrow.com). */
const PAKKET_EN = {
  start: { naam: 'Start', omschrijving: 'One-page template website: who you are, what you do, opening hours, contact and directions. Mobile-friendly and live within a week.' },
  groei: { naam: 'Growth', omschrijving: 'Template website of up to 5 pages, connected to your booking system or WhatsApp, with basic search engine setup.' },
  eigen: { naam: 'Custom design', omschrijving: 'Fully custom design made for your business, Google Business Profile set up and an hour of explanation.' },
  pro: { naam: 'Custom design', omschrijving: 'Fully custom design made for your business, Google Business Profile set up and an hour of explanation.' }
};
const WERKWIJZE_EN = 'After you accept, we plan a short intake. Within a week there is a first version; then I process your feedback and the site goes live. Payment: 50% on acceptance, 50% on delivery. Care and hosting can be cancelled monthly.';

/* Het groeiplan: van eerste klant naar volwaardig bedrijf. De structuur staat hier,
   wat af is staat in meta/plan. Mijlpalen met `auto` vinken zichzelf af op basis van de data. */
const PLAN = [
  { id: 'f0', titel: 'Fundament', doel: 'Alles klaar om aan te spreken: naam, domein, kaartjes en een eerste demo.', mijlpalen: [
    { id: 'domein', titel: 'Domeinen wavemarrow.nl en wavemarrow.com in bezit', kw: 'wavemarrow.nl' },
    { id: 'kvk', titel: 'Bedrijfsnaam gecheckt in het KVK-register en ingeschreven', kw: 'kvk' },
    { id: 'kaartjes', titel: 'Visitekaartjes met Wavemarrow gekozen en besteld', kw: 'visitekaartje' },
    { id: 'demo1', titel: 'Eerste demo-site gebouwd', auto: 'demo1' },
    { id: 'leads30', titel: 'Leadlijst met 30 bedrijven', auto: 'leads30' }
  ] },
  { id: 'f1', titel: 'Eerste klanten', doel: 'Bewijs dat het werkt: drie betalende klanten en iets om te laten zien.', mijlpalen: [
    { id: 'klant1', titel: 'Eerste klant binnen', auto: 'klant1' },
    { id: 'klant3', titel: 'Drie klanten binnen', auto: 'klant3' },
    { id: 'review1', titel: 'Eerste echte review of quote van een klant' },
    { id: 'portfolio', titel: 'Portfolio met drie projecten op je eigen site' }
  ] },
  { id: 'f2', titel: 'Ritme: één site per week', doel: 'Een vaste machine: elke week 10 bedrijven aanspreken en gemiddeld één site opleveren.', mijlpalen: [
    { id: 'streak4', titel: 'Vier weken op rij je weekdoel aangesproken', auto: 'streak4' },
    { id: 'maand4', titel: 'Vier klanten in één maand', auto: 'maand4' },
    { id: 'werkwijze', titel: 'Vaste werkwijze vastgelegd: intake, demo, offerte, oplevering' },
    { id: 'doorverwijzing', titel: 'Eerste klant via doorverwijzing' }
  ] },
  { id: 'f3', titel: 'Terugkerende omzet', doel: 'Onderhoudsabonnementen zorgen voor inkomen dat elke maand terugkomt.', mijlpalen: [
    { id: 'mrr5', titel: 'Vijf onderhoudsabonnementen', auto: 'mrr5' },
    { id: 'mrr20', titel: 'Twintig onderhoudsabonnementen', auto: 'mrr20' },
    { id: 'upsell', titel: 'Extra dienst in het aanbod (bijv. Google Bedrijfsprofiel of vindbaarheid)' },
    { id: 'admin', titel: 'Boekhouding en btw-aangifte op orde' }
  ] },
  { id: 'f4', titel: 'Opschalen', doel: 'Van solo naar bedrijf: specialiseren, sjablonen en hulp.', mijlpalen: [
    { id: 'omzet10k', titel: '€ 10.000 aan opdrachten getekend', auto: 'omzet10k' },
    { id: 'niche', titel: 'Niche gekozen (bijv. kappers en beauty) en de site daarop ingericht' },
    { id: 'sjablonen', titel: 'Eigen sjablonen per branche, oplevering in drie dagen' },
    { id: 'hulp', titel: 'Eerste freelancer of stagiair ingeschakeld' }
  ] }
];
