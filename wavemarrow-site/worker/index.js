/**
 * Wavemarrow-website als Cloudflare Worker.
 *
 * - Levert de statische site uit (gebundeld in files.gen.js door build.py) met strenge beveiligingsheaders.
 * - wavemarrow.nl is de Nederlandse site, wavemarrow.com de Engelse (bestanden onder /en in de bundel).
 *   www.wavemarrow.nl en www.wavemarrow.com sturen door naar de kale domeinen.
 * - POST /api/aanvraag: contactformulier. Controleert invoer, Turnstile en misbruik,
 *   en slaat de aanvraag op in D1 (binding DB). Wavemarrow HQ haalt aanvragen daar op.
 * - GET /akkoord/<token>: een offerte die de klant online kan accepteren (gemaakt in HQ).
 *   POST /api/akkoord: legt het akkoord vast (naam, tijd, versleuteld IP) en stuurt een mail.
 *
 * Geheimen (secrets): TURNSTILE_SECRET, IP_SALT, KVK en BTW_ID (bedrijfsgegevens, ingevuld in de HTML op __WM_KVK__ / __WM_BTW__).
 * Optioneel: NOTIFY (send_email-binding) + NOTIFY_TO voor een mailtje bij elke aanvraag.
 */
import { EmailMessage } from 'cloudflare:email';
import { FILES } from './files.gen.js';

let LEGAL_ENV = {}; // geheimen KVK/BTW_ID voor fillLegal in sjablonen
const CANONICAL = 'wavemarrow.nl';
const CANONICAL_EN = 'wavemarrow.com';
const REDIRECT_HOSTS = { 'www.wavemarrow.nl': CANONICAL, 'www.wavemarrow.com': CANONICAL_EN };
const EN_HOSTS = new Set([CANONICAL_EN, 'en.localhost']); // en.localhost: lokaal testen van de Engelse site
// Nederlandse adressen die op wavemarrow.com binnenkomen (oude links) -> Engelse tegenhanger.
const NL_TO_EN = { '/werk/': '/work/', '/prijzen/': '/pricing/', '/voorwaarden/': '/terms/', '/contact/bedankt/': '/contact/thanks/' };
const SOORTEN = new Set(['website', 'eigen-ontwerp', 'web-app', 'app-design', 'onderhoud', 'anders']);
const BUDGETTEN = new Set(['onbekend', 'tot-1000', '1000-2500', '2500-plus']);
const MAX_BODY = 32 * 1024;
const RATE_LIMIT_PER_HOUR = 5;

export default {
  async fetch(request, env, ctx) {
    LEGAL_ENV = env;
    const url = new URL(request.url);

    if (REDIRECT_HOSTS[url.hostname]) {
      const target = new URL(url.pathname + url.search, `https://${REDIRECT_HOSTS[url.hostname]}`);
      return Response.redirect(target.toString(), 301);
    }
    const en = EN_HOSTS.has(url.hostname);
    if (en && url.pathname.startsWith('/akkoord/')) {
      return Response.redirect(new URL(url.pathname + url.search, `https://${CANONICAL}`).toString(), 301);
    }
    if (en && NL_TO_EN[url.pathname]) {
      return withHeaders(Response.redirect(new URL(NL_TO_EN[url.pathname] + url.search, url).toString(), 301), url);
    }
    if (!en && url.pathname.startsWith('/accept/')) {
      return Response.redirect(new URL(url.pathname + url.search, `https://${CANONICAL_EN}`).toString(), 301);
    }
    if (!en && (url.pathname === '/en' || url.pathname.startsWith('/en/'))) {
      return Response.redirect(new URL(url.pathname.slice(3) || '/', `https://${CANONICAL_EN}`).toString(), 301);
    }

    let res;
    try {
      if (url.pathname === '/api/aanvraag') res = await handleAanvraag(request, env, ctx, url);
      else if (url.pathname === '/api/akkoord') res = await handleAkkoordPost(request, env, ctx, url);
      else if (!en && url.pathname.startsWith('/akkoord/')) res = await handleAkkoordPage(request, env, url, false);
      else if (en && url.pathname.startsWith('/accept/')) res = await handleAkkoordPage(request, env, url, true);
      else if (url.pathname === '/api/health') res = json({ ok: true });
      else if (url.pathname.startsWith('/api/')) res = json({ ok: false, error: 'Niet gevonden.' }, 404);
      else res = await serveStatic(request, url, en, env);
    } catch (err) {
      console.error('Onverwachte fout', err && err.stack ? err.stack : err);
      res = url.pathname.startsWith('/api/')
        ? json({ ok: false, error: 'Er ging iets mis aan mijn kant. Probeer het later opnieuw of mail naar guyon@wavemarrow.nl.' }, 500)
        : new Response('Er ging iets mis. Probeer het later opnieuw.', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    return withHeaders(res, url);
  },
};

/* ------------------------------------------------------------------ statische bestanden */
const decoded = new Map();
function fileBody(path) {
  const f = FILES[path];
  if (!decoded.has(path)) {
    if (f.b64) {
      const bin = atob(f.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      decoded.set(path, bytes);
    } else decoded.set(path, f.text);
  }
  return decoded.get(path);
}

/* Bedrijfsgegevens uit de Cloudflare-geheimen in de HTML zetten (staan bewust niet in de code). */
function fillLegal(text, env) {
  if (typeof text !== 'string' || !text.includes('__WM_')) return text;
  return text.replace(/__WM_KVK__/g, escapeHtml((env && env.KVK) || '')).replace(/__WM_BTW__/g, escapeHtml((env && env.BTW_ID) || ''));
}
let legalTag = null;
async function legalEtag(env) {
  if (legalTag === null) legalTag = (await sha256Hex(`${(env && env.KVK) || ''}|${(env && env.BTW_ID) || ''}`)).slice(0, 8);
  return legalTag;
}

function serveStatic(request, url, en = false, env = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Methode niet toegestaan.', { status: 405, headers: { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' } });
  }
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { path = url.pathname; }
  let key = null;
  if (path.startsWith('/_tpl/') || (!en && path.startsWith('/en/'))) path = '/__niet-gevonden__';
  // Op wavemarrow.com eerst de Engelse versie; gedeelde bestanden (CSS, lettertypes, beelden, iconen) uit de root.
  const P = en ? '/en' : '';
  const shared = p => FILES[p] && !p.endsWith('.html') && !FILES[p].type.startsWith('text/html') && !/^\/(robots\.txt|sitemap\.xml)$/.test(p);
  if (path.endsWith('/') && FILES[P + path + 'index.html']) key = P + path + 'index.html';
  else if (!path.endsWith('/') && FILES[P + path] && !path.endsWith('.html')) key = P + path;
  else if (en && !path.endsWith('/') && shared(path)) key = path;
  else if (!path.endsWith('/') && FILES[P + path + '/index.html']) {
    return new Response(null, { status: 307, headers: { location: url.pathname + '/' + url.search } });
  } else if (path.endsWith('/index.html') && FILES[P + path]) {
    return new Response(null, { status: 307, headers: { location: url.pathname.slice(0, -10) + url.search } });
  }
  const status = key ? 200 : 404;
  if (!key) key = P + '/404.html';
  const f = FILES[key];
  const isHtml = f.type.startsWith('text/html');
  return (isHtml ? legalEtag(env) : Promise.resolve('')).then(tag => {
  const etag = tag ? f.etag.slice(0, -1) + '-' + tag + '"' : f.etag;
  const headers = new Headers({ 'content-type': f.type, etag });
  if (f.type.startsWith('text/html')) headers.set('cache-control', 'public, max-age=0, must-revalidate');
  if (status === 200) {
    const inm = request.headers.get('if-none-match');
    if (inm && inm.split(',').map(x => x.trim()).includes(etag)) return new Response(null, { status: 304, headers });
  }
  const body = isHtml ? fillLegal(fileBody(key), env) : fileBody(key);
  return new Response(request.method === 'HEAD' ? null : body, { status, headers });
  });
}

/* ------------------------------------------------------------------ headers */
function withHeaders(res, url) {
  const out = new Response(res.body, res);
  const h = out.headers;
  const https = url.protocol === 'https:';
  h.set('Content-Security-Policy', [
    "default-src 'self'",
    // Google-hosts alleen voor de Google Ads-tag, die pas laadt na toestemming (assets/consent.js).
    "script-src 'self' https://challenges.cloudflare.com https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com",
    "frame-src https://challenges.cloudflare.com https://td.doubleclick.net https://bid.g.doubleclick.net https://www.googletagmanager.com",
    "connect-src 'self' https://challenges.cloudflare.com https://www.google.com https://www.google.nl https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.googleadservices.com https://pagead2.googlesyndication.com https://www.googletagmanager.com",
    "img-src 'self' data: https://www.google.com https://www.google.nl https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; '));
  if (https) h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (url.hostname.endsWith('.workers.dev')) h.set('X-Robots-Tag', 'noindex, nofollow');
  const p = url.pathname;
  if (out.status === 200 && (p.startsWith('/assets/') || /\.(png|jpg|svg|webmanifest)$/.test(p))) {
    const versioned = p.startsWith('/assets/fonts/') || p.startsWith('/assets/img/') || url.searchParams.has('v');
    h.set('Cache-Control', versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
  } else if (p.startsWith('/api/') || p.startsWith('/akkoord/') || p.startsWith('/accept/')) {
    h.set('Cache-Control', 'no-store');
  }
  if (p.startsWith('/akkoord/') || p.startsWith('/accept/')) {
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('Referrer-Policy', 'same-origin');
  }
  return out;
}

/* Een Origin-header van een andere site? 'null' (privacy-instellingen) en ontbrekend tellen niet als vreemd. */
function foreignOrigin(origin, url) {
  if (!origin || origin === 'null') return false;
  try { return new URL(origin).host !== url.host; } catch { return true; }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

/* ------------------------------------------------------------------ formulier */
async function handleAanvraag(request, env, ctx, url) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Gebruik het formulier op /contact/.' }, 405);
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  let en = EN_HOSTS.has(url.hostname);
  const M = key => (en ? MSG_EN : MSG_NL)[key];
  const fail = (status, error, fields) => (wantsJson ? json({ ok: false, error, fields }, status) : htmlError(status, error, en));
  const thanks = () => Response.redirect(new URL(en ? '/contact/thanks/' : '/contact/bedankt/', url).toString(), 303);

  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return fail(413, M('tooLong'));
  const origin = request.headers.get('origin');
  if (foreignOrigin(origin, url)) return fail(403, M('origin'));

  let data;
  try {
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('application/json')) data = await request.json();
    else {
      const fd = await request.formData();
      data = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === 'string'));
    }
  } catch {
    return fail(400, M('unreadable'));
  }
  const s = k => (typeof data[k] === 'string' ? data[k] : '').trim();
  if (s('lang') === 'en') en = true;

  // Honeypot: echte bezoekers zien dit veld niet. Doe alsof het gelukt is.
  if (s('website')) return wantsJson ? json({ ok: true }) : thanks();

  const v = {
    naam: s('naam').replace(/\s+/g, ' '),
    email: s('email').toLowerCase(),
    telefoon: s('telefoon'),
    bedrijf: s('bedrijf'),
    soort: s('soort') || 'website',
    budget: s('budget') || 'onbekend',
    bericht: s('bericht').replace(/\r\n/g, '\n'),
    akkoord: s('akkoord'),
  };
  const fields = {};
  if (v.naam.length < 2 || v.naam.length > 100) fields.naam = M('naam');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email) || v.email.length > 160) fields.email = M('email');
  if (v.telefoon.length > 40 || (v.telefoon && !/^[\d\s()+\-./]{6,40}$/.test(v.telefoon))) fields.telefoon = M('telefoon');
  if (v.bedrijf.length > 120) fields.bedrijf = M('bedrijf');
  if (!SOORTEN.has(v.soort)) fields.soort = M('soort');
  if (!BUDGETTEN.has(v.budget)) fields.budget = M('budget');
  if (v.bericht.length < 10) fields.bericht = M('bericht');
  if (v.bericht.length > 4000) fields.bericht = M('berichtLang');
  if (v.akkoord !== 'ja') fields.akkoord = M('akkoord');
  if (Object.keys(fields).length) return fail(400, M('check'), fields);

  // Spamcontrole met Cloudflare Turnstile.
  if (!env.TURNSTILE_SECRET) {
    console.error('TURNSTILE_SECRET ontbreekt');
    return fail(500, M('unavailable'));
  }
  const token = s('cf-turnstile-response');
  if (!token) return fail(400, M('robot'));
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ts = await verifyTurnstile(env.TURNSTILE_SECRET, token, ip);
  if (!ts) return fail(400, M('spam'));

  // Misbruik beperken: maximaal een paar aanvragen per uur per (versleuteld) IP-adres.
  const ipHash = await sha256Hex(`${ip}|${env.IP_SALT || 'wavemarrow'}`);
  const now = new Date();
  const since = new Date(now.getTime() - 3600 * 1000).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM aanvragen WHERE ip_hash = ?1 AND created_at > ?2').bind(ipHash, since).first();
  if (recent && recent.n >= RATE_LIMIT_PER_HOUR) return fail(429, M('rate'));

  const pagina = (request.headers.get('referer') || '').slice(0, 300);
  await env.DB.prepare(
    `INSERT INTO aanvragen (created_at, naam, email, telefoon, bedrijf, soort, budget, bericht, pagina, ip_hash, status)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'nieuw')`
  ).bind(now.toISOString(), v.naam, v.email, v.telefoon || null, v.bedrijf || null, v.soort, v.budget, v.bericht, pagina || null, ipHash).run();

  if (env.NOTIFY && env.NOTIFY_TO) ctx.waitUntil(notify(env, v, en).catch(e => console.error('Mail niet verstuurd', e && e.message)));

  return wantsJson ? json({ ok: true }) : thanks();
}

async function verifyTurnstile(secret, token, ip) {
  const body = new FormData();
  body.append('secret', secret);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const j = await r.json();
    return j && j.success === true;
  } catch (e) {
    console.error('Turnstile niet bereikbaar', e && e.message);
    return false;
  }
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

function b64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function notify(env, v, en = false) {
  const subject = `${en ? '[EN] ' : ''}Nieuwe aanvraag: ${v.naam}${v.bedrijf ? ' (' + v.bedrijf + ')' : ''}`;
  const text = [
    ...(en ? ['Via de Engelse site (wavemarrow.com). Antwoord in het Engels.', ''] : []),
    `Naam: ${v.naam}`, `E-mail: ${v.email}`, `Telefoon: ${v.telefoon || '-'}`, `Bedrijf: ${v.bedrijf || '-'}`,
    `Wat: ${v.soort}`, `Budget: ${v.budget}`, '', v.bericht, '', 'Deze aanvraag staat ook klaar in Wavemarrow HQ.',
  ].join('\n');
  const from = 'website@wavemarrow.nl';
  const raw = [
    `From: Wavemarrow website <${from}>`,
    `To: <${env.NOTIFY_TO}>`,
    `Reply-To: <${v.email}>`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Message-ID: <${crypto.randomUUID()}@wavemarrow.nl>`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text).replace(/.{1,76}/g, '$&\r\n'),
  ].join('\r\n');
  await env.NOTIFY.send(new EmailMessage(from, env.NOTIFY_TO, raw));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const MSG_NL = {
  tooLong: 'Je bericht is te lang. Maak het iets korter.', origin: 'Dit formulier kan alleen vanaf de website worden verstuurd.',
  unreadable: 'Het formulier kon niet worden gelezen. Probeer het opnieuw.', naam: 'Vul je naam in.', email: 'Vul een geldig e-mailadres in.',
  telefoon: 'Vul een geldig telefoonnummer in, of laat het leeg.', bedrijf: 'Gebruik maximaal 120 tekens.', soort: 'Kies waar ik je mee kan helpen.',
  budget: 'Kies een budget.', bericht: 'Vertel in een paar woorden waar je mee geholpen wilt worden.', berichtLang: 'Je bericht is te lang (maximaal 4000 tekens).',
  akkoord: 'Geef toestemming zodat ik je kan antwoorden.', check: 'Controleer de gemarkeerde velden.',
  unavailable: 'Het formulier is tijdelijk niet beschikbaar. Mail gerust naar guyon@wavemarrow.nl.',
  robot: 'Bevestig nog even dat je geen robot bent (het vakje boven de knop).', spam: 'De spamcontrole is niet gelukt. Ververs de pagina en probeer het opnieuw.',
  rate: 'Je hebt net al een paar aanvragen verstuurd. Probeer het over een uur opnieuw of mail naar guyon@wavemarrow.nl.',
};
const MSG_EN = {
  tooLong: 'Your message is too long. Please make it a little shorter.', origin: 'This form can only be sent from the website.',
  unreadable: 'The form could not be read. Please try again.', naam: 'Please enter your name.', email: 'Please enter a valid email address.',
  telefoon: 'Please enter a valid phone number, or leave it empty.', bedrijf: 'Please use at most 120 characters.', soort: 'Please choose what I can help you with.',
  budget: 'Please choose a budget.', bericht: 'Tell me in a few words what you need help with.', berichtLang: 'Your message is too long (4000 characters at most).',
  akkoord: 'Please give permission so I can reply to you.', check: 'Please check the highlighted fields.',
  unavailable: 'The form is temporarily unavailable. Feel free to email guyon@wavemarrow.com.',
  robot: 'Please confirm you are not a robot (the box above the button).', spam: 'The spam check failed. Please refresh the page and try again.',
  rate: 'You have just sent a few enquiries. Please try again in an hour or email guyon@wavemarrow.com.',
};

function htmlError(status, msg, en = false) {
  const t = en
    ? { lang: 'en', title: 'Enquiry not sent', h: 'Your enquiry has not been sent yet', back: 'Back to the form' }
    : { lang: 'nl', title: 'Aanvraag niet verstuurd', h: 'Je aanvraag is nog niet verstuurd', back: 'Terug naar het formulier' };
  const body = `<!doctype html><html lang="${t.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title} · Wavemarrow</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/assets/site.css"></head>
<body><main id="main"><section class="section"><div class="wrap" style="max-width:760px"><div class="success" style="background:#FDECEA;border-color:#F6C9C5">
<h1 style="font-size:clamp(30px,4vw,44px)">${t.h}</h1><p class="lead">${escapeHtml(msg)}</p>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">${t.back}</a></div></div></div></section></main></body></html>`;
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/* ------------------------------------------------------------------ online akkoord op een offerte */
// Nederlandse offertes: https://wavemarrow.nl/akkoord/<token>. Engelse offertes (data.taal = 'en'): https://wavemarrow.com/accept/<token>.
const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
const TZ = 'Europe/Amsterdam';
const vandaagNL = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // JJJJ-MM-DD
const offerLink = (o, en) => (en ? `https://${CANONICAL_EN}/accept/${o.token}` : `https://${CANONICAL}/akkoord/${o.token}`);

const AK = {
  nl: {
    locale: 'nl-NL', money: 'nl-NL', path: '/akkoord/', terms: '/voorwaarden/', mail: 'guyon@wavemarrow.nl', vat: 'btw', kvk: 'KVK', vatNr: 'Btw',
    quote: 'Offerte', date: 'Datum', validUntil: 'Geldig tot en met', for: 'Voor', desc: 'Omschrijving', amount: 'Bedrag',
    total: 'Totaal', exVat: ' excl. btw', vat21: 'Btw 21%', incVat: 'Totaal incl. btw',
    kor: 'Vrijgesteld van btw op grond van de kleineondernemersregeling (KOR).',
    care: (m, kor) => `<strong>Onderhoud en hosting:</strong> ${m} per maand${kor ? '' : ' excl. btw'}, maandelijks opzegbaar. Hosting, updates, back-ups en kleine wijzigingen inbegrepen.`,
    howTitle: 'Werkwijze en betaling', termsLine: 'Op deze offerte zijn de <a href="/voorwaarden/">algemene voorwaarden van Wavemarrow</a> van toepassing.',
    goneTitle: 'Deze offerte is niet (meer) beschikbaar',
    goneText: 'Controleer of je de volledige link uit de mail hebt geopend. Klopt dat wel, dan is de offerte ingetrokken of vervangen. Mail gerust naar',
    doneTitle: 'Akkoord gegeven', doneBy: (n, t) => `Door <strong>${n}</strong> op ${t}.`,
    doneText: 'Bedankt voor het vertrouwen! Ik neem binnen één werkdag contact met je op voor de intake. Bewaar deze pagina, of sla hem op als pdf via Afdrukken in je browser.',
    expTitle: 'Deze offerte is verlopen', expText: d => `Hij was geldig tot en met ${d}. Wil je toch verder? Mail naar <a href="mailto:guyon@wavemarrow.nl">guyon@wavemarrow.nl</a>, dan stuur ik je een nieuwe.`,
    signTitle: 'Akkoord geven', signText: 'Lees de offerte en de <a href="/voorwaarden/">algemene voorwaarden</a>. Akkoord? Vul je naam in en bevestig. Daarmee geef je de opdracht.',
    errName: 'Vul je volledige naam in.', errBox: 'Zet het vinkje om akkoord te geven.', errOther: 'Er ging iets mis. Probeer het opnieuw.',
    nameLabel: 'Je volledige naam', consent: n => `Ik ga akkoord met offerte ${n} en de algemene voorwaarden, en geef Wavemarrow de opdracht.`,
    button: 'Akkoord geven', proof: 'Je naam, het tijdstip en een versleutelde code van je internetverbinding worden vastgelegd als bewijs van je akkoord.',
    heroTitle: k => `Offerte voor ${k}`, heroLead: 'Fijn dat je er bent. Hieronder staat alles wat we hebben afgesproken. Je geeft je akkoord met één klik, onderaan of rechts.',
    errTitle: 'Je akkoord is nog niet verwerkt', errHelp: 'Lukt het niet? Mail naar',
    eOrigin: 'Akkoord geven kan alleen via de offertepagina.', eSize: 'Het formulier is te groot.', eRead: 'Het formulier kon niet worden gelezen.',
    eLink: 'Deze link klopt niet.', eGone: 'Deze offerte bestaat niet (meer).',
  },
  en: {
    locale: 'en-GB', money: 'en-IE', path: '/accept/', terms: '/terms/', mail: 'guyon@wavemarrow.com', vat: 'VAT', kvk: 'Chamber of Commerce (KVK)', vatNr: 'VAT no.',
    quote: 'Quote', date: 'Date', validUntil: 'Valid until', for: 'For', desc: 'Description', amount: 'Amount',
    total: 'Total', exVat: ' excl. VAT', vat21: 'Dutch VAT 21%', incVat: 'Total incl. VAT',
    kor: 'Exempt from VAT under the Dutch small business scheme (KOR).',
    care: (m, kor) => `<strong>Care and hosting:</strong> ${m} per month${kor ? '' : ' excl. VAT'}, cancellable monthly. Hosting, updates, backups and small changes included.`,
    howTitle: 'How we work and payment', termsLine: 'The <a href="/terms/">terms and conditions of Wavemarrow</a> apply to this quote.',
    vatNote: 'VAT is shown at the Dutch rate. If you are a business elsewhere in the EU with a valid VAT number, or outside the EU, Dutch VAT usually does not apply and your invoice will be adjusted accordingly.',
    goneTitle: 'This quote is not available (anymore)',
    goneText: 'Please check that you opened the full link from the email. If you did, the quote has been withdrawn or replaced. Feel free to email',
    doneTitle: 'Accepted', doneBy: (n, t) => `By <strong>${n}</strong> on ${t}.`,
    doneText: 'Thank you for your trust! I will contact you within one working day to plan the intake. Keep this page, or save it as a PDF using Print in your browser.',
    expTitle: 'This quote has expired', expText: d => `It was valid until ${d}. Still want to go ahead? Email <a href="mailto:guyon@wavemarrow.com">guyon@wavemarrow.com</a> and I will send you a new one.`,
    signTitle: 'Accept this quote', signText: 'Read the quote and the <a href="/terms/">terms and conditions</a>. Happy with it? Enter your name and confirm. That gives Wavemarrow the assignment.',
    errName: 'Please enter your full name.', errBox: 'Please tick the box to accept.', errOther: 'Something went wrong. Please try again.',
    nameLabel: 'Your full name', consent: n => `I accept quote ${n} and the terms and conditions, and give Wavemarrow the assignment.`,
    button: 'Accept quote', proof: 'Your name, the time and an encrypted code of your internet connection are recorded as proof of your acceptance.',
    heroTitle: k => `Quote for ${k}`, heroLead: 'Good to see you. Below is everything we agreed. You can accept with a single click, below or on the right.',
    errTitle: 'Your acceptance has not been processed yet', errHelp: 'Not working? Email',
    eOrigin: 'You can only accept through the quote page.', eSize: 'The form is too large.', eRead: 'The form could not be read.',
    eLink: 'This link is not valid.', eGone: 'This quote does not exist (anymore).',
  },
};
const T = en => AK[en ? 'en' : 'nl'];
const eurL = (n, en) => new Intl.NumberFormat(T(en).money, { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const eur = n => eurL(n, false);
const datumL = (d, en) => {
  const [y, m, dd] = String(d || '').split('-').map(Number);
  if (!y) return '';
  return new Intl.DateTimeFormat(T(en).locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, dd)));
};
const tijdL = (iso, en) => new Intl.DateTimeFormat(T(en).locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ, timeZoneName: en ? 'short' : undefined }).format(new Date(iso));
const tijdNL = iso => tijdL(iso, false);

async function loadOfferte(env, token) {
  if (!TOKEN_RE.test(token)) return null;
  const row = await env.DB.prepare('SELECT token, nummer, klant, data, geldig_tot, status, akkoord_naam, akkoord_at FROM offertes WHERE token = ?1').bind(token).first();
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.data) || {}; } catch { data = {}; }
  return { ...row, data, en: data.taal === 'en' };
}

function akkoordTemplate(content, status = 200, en = false) {
  const tpl = FILES[en ? '/en/_tpl/accept.html' : '/_tpl/akkoord.html'];
  const page = fillLegal(tpl.text, LEGAL_ENV).replace('<!--AKKOORD-->', content);
  return new Response(page, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

function offerteHtml(o) {
  const en = o.en, t = T(en);
  const d = o.data, a = d.afzender || {};
  const regels = Array.isArray(d.regels) ? d.regels : [];
  const totaal = regels.reduce((s, r) => s + (Number(r.bedrag) || 0), 0);
  const kor = d.btwStatus === 'kor';
  const btw = kor ? 0 : Math.round(totaal * 21) / 100;
  const e = escapeHtml, m = n => e(eurL(n, en));
  const afz = [a.naam, a.adres, a.telefoon, a.email].filter(Boolean).map(e).join('<br>');
  return `<article class="offer-doc" aria-label="${t.quote} ${e(o.nummer)}">
<div class="offer-top"><div><p class="offer-brand">${e((a.bedrijf || 'Wavemarrow').toLowerCase())}<span>.</span></p><p class="offer-muted">${t.quote} ${e(o.nummer)}</p></div>
<div class="offer-from">${afz}${a.kvk ? `<br>${t.kvk} ${e(a.kvk)}` : ''}${a.btwnummer ? `<br>${t.vatNr} ${e(a.btwnummer)}` : ''}</div></div>
<p class="offer-muted">${t.date}: ${e(datumL(d.datum, en))} · ${t.validUntil}: ${e(datumL(o.geldig_tot, en))}</p>
<p><strong>${t.for}:</strong> ${e(o.klant)}</p>
${d.intro ? `<p class="offer-pre">${e(d.intro)}</p>` : ''}
<div class="offer-table-wrap"><table class="offer-table">
<thead><tr><th>${t.desc}</th><th class="r">${t.amount}</th></tr></thead>
<tbody>${regels.map(r => `<tr><td class="offer-pre">${e(r.omschrijving || '')}</td><td class="r">${m(r.bedrag)}</td></tr>`).join('')}</tbody>
<tfoot>
<tr><td><strong>${t.total}${kor ? '' : t.exVat}</strong></td><td class="r"><strong>${m(totaal)}</strong></td></tr>
${kor ? `<tr><td colspan="2" class="offer-muted">${t.kor}</td></tr>`
      : `<tr><td>${t.vat21}</td><td class="r">${m(btw)}</td></tr><tr><td><strong>${t.incVat}</strong></td><td class="r"><strong>${m(totaal + btw)}</strong></td></tr>`}
</tfoot></table></div>
${en && !kor ? `<p class="offer-muted">${t.vatNote}</p>` : ''}
${Number(d.onderhoud) > 0 ? `<p>${t.care(m(d.onderhoud), kor)}</p>` : ''}
${d.werkwijze ? `<h2>${t.howTitle}</h2><p class="offer-pre">${e(d.werkwijze)}</p>` : ''}
${d.notitie ? `<p class="offer-pre">${e(d.notitie)}</p>` : ''}
<p class="offer-muted">${t.termsLine}</p>
</article>`;
}

function akkoordError(status, msg, en = false) {
  const t = T(en);
  return akkoordTemplate(`<section class="section"><div class="wrap" style="max-width:760px"><div class="success" style="background:#FDECEA;border-color:#F6C9C5">
<h1 style="font-size:clamp(30px,4vw,44px)">${t.errTitle}</h1><p class="lead">${escapeHtml(msg)} ${t.errHelp} <a href="mailto:${t.mail}">${t.mail}</a>.</p></div></div></section>`, status, en);
}

async function handleAkkoordPage(request, env, url, hostEn = false) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed.', { status: 405, headers: { allow: 'GET, HEAD' } });
  const token = url.pathname.slice(T(hostEn).path.length).replace(/\/$/, '');
  const o = await loadOfferte(env, token);
  if (o && o.en !== hostEn) return Response.redirect(offerLink(o, o.en) + url.search, 301); // juiste taal = juiste domein
  const t = T(hostEn);
  if (!o || o.status === 'ingetrokken') {
    return akkoordTemplate(`<section class="section"><div class="wrap" style="max-width:760px"><div class="success" style="background:#FDECEA;border-color:#F6C9C5">
<h1 style="font-size:clamp(30px,4vw,44px)">${t.goneTitle}</h1>
<p class="lead">${t.goneText} <a href="mailto:${t.mail}">${t.mail}</a>.</p></div></div></section>`, 404, hostEn);
  }
  const en = o.en;
  const e = escapeHtml;
  const verlopen = o.status === 'open' && o.geldig_tot < vandaagNL();
  let side;
  if (o.status === 'akkoord') {
    side = `<div class="offer-state ok" role="status"><p class="offer-state-title">${t.doneTitle}</p>
<p>${t.doneBy(e(o.akkoord_naam), e(tijdL(o.akkoord_at, en)))}</p>
<p>${t.doneText}</p></div>`;
  } else if (verlopen) {
    side = `<div class="offer-state warn"><p class="offer-state-title">${t.expTitle}</p>
<p>${t.expText(e(datumL(o.geldig_tot, en)))}</p></div>`;
  } else {
    const fout = url.searchParams.get('fout');
    side = `<form class="offer-sign" method="post" action="/api/akkoord" novalidate>
<p class="offer-state-title">${t.signTitle}</p>
<p>${t.signText}</p>
${fout ? `<p class="offer-error" role="alert">${fout === 'naam' ? t.errName : fout === 'vinkje' ? t.errBox : t.errOther}</p>` : ''}
<input type="hidden" name="token" value="${e(o.token)}">
<div class="field"><label for="a-naam">${t.nameLabel}</label><input class="input" id="a-naam" name="naam" autocomplete="name" required minlength="2" maxlength="100"></div>
<label class="consent field" for="a-ok"><input type="checkbox" id="a-ok" name="akkoord" value="ja" required><span>${t.consent(e(o.nummer))}</span></label>
<button class="btn btn-ink" type="submit">${t.button}</button>
<p class="offer-muted small">${t.proof}</p>
</form>`;
  }
  return akkoordTemplate(`<section class="page-hero" aria-labelledby="page-title"><div class="wrap">
<span class="eyebrow">${t.quote} ${e(o.nummer)}</span>
<h1 id="page-title">${t.heroTitle(e(o.klant))}</h1>
<p class="lead">${t.heroLead}</p>
</div></section>
<section class="section offer-section" aria-label="${t.quote}"><div class="wrap offer-grid">
${offerteHtml(o)}
<aside class="offer-aside">${side}</aside>
</div></section>`, 200, en);
}

async function handleAkkoordPost(request, env, ctx, url) {
  const hostEn = EN_HOSTS.has(url.hostname);
  const t = T(hostEn);
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  const origin = request.headers.get('origin');
  if (foreignOrigin(origin, url)) return akkoordError(403, t.eOrigin, hostEn);
  if (Number(request.headers.get('content-length') || 0) > 4096) return akkoordError(413, t.eSize, hostEn);
  let fd;
  try { fd = await request.formData(); } catch { return akkoordError(400, t.eRead, hostEn); }
  const s = k => (typeof fd.get(k) === 'string' ? fd.get(k) : '').trim();
  const token = s('token');
  const naam = s('naam').replace(/\s+/g, ' ');
  if (!TOKEN_RE.test(token)) return akkoordError(400, t.eLink, hostEn);
  const back = q => Response.redirect(new URL(`${t.path}${token}${q ? '?fout=' + q : ''}`, url).toString(), 303);
  if (naam.length < 2 || naam.length > 100) return back('naam');
  if (s('akkoord') !== 'ja') return back('vinkje');
  const o = await loadOfferte(env, token);
  if (!o) return akkoordError(404, t.eGone, hostEn);
  if (o.status !== 'open' || o.geldig_tot < vandaagNL()) return back('');
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ipHash = await sha256Hex(`${ip}|${env.IP_SALT || 'wavemarrow'}`);
  const now = new Date().toISOString();
  const r = await env.DB.prepare("UPDATE offertes SET status = 'akkoord', akkoord_naam = ?1, akkoord_at = ?2, akkoord_ip_hash = ?3 WHERE token = ?4 AND status = 'open'")
    .bind(naam, now, ipHash, token).run();
  if (r.meta && r.meta.changes === 1 && env.NOTIFY && env.NOTIFY_TO) {
    ctx.waitUntil(notifyAkkoord(env, o, naam, now).catch(e => console.error('Mail niet verstuurd', e && e.message)));
  }
  return back('');
}

async function notifyAkkoord(env, o, naam, at) {
  const regels = Array.isArray(o.data.regels) ? o.data.regels : [];
  const totaal = regels.reduce((s, r) => s + (Number(r.bedrag) || 0), 0);
  const subject = `${o.en ? '[EN] ' : ''}Akkoord! Offerte ${o.nummer} van ${o.klant}`;
  const text = [
    `${naam} heeft op ${tijdNL(at)} akkoord gegeven op offerte ${o.nummer} voor ${o.klant}.`,
    `Totaal: ${eur(totaal)}${o.data.btwStatus === 'kor' ? '' : ' excl. btw'}.`, '',
    `Bekijk de offerte: ${offerLink(o, o.en)}`, '',
    'Wavemarrow HQ zet de lead op "klant" zodra je daar Aanvragen ophalen doet of je werkdag start.',
  ].join('\n');
  const from = 'website@wavemarrow.nl';
  const raw = [
    `From: Wavemarrow website <${from}>`, `To: <${env.NOTIFY_TO}>`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`, `Message-ID: <${crypto.randomUUID()}@wavemarrow.nl>`,
    `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '', b64(text).replace(/.{1,76}/g, '$&\r\n'),
  ].join('\r\n');
  await env.NOTIFY.send(new EmailMessage(from, env.NOTIFY_TO, raw));
}
