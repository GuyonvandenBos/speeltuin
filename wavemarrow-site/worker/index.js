/**
 * Wavemarrow-website als Cloudflare Worker.
 *
 * - Levert de statische site uit (gebundeld in files.gen.js door build.py) met strenge beveiligingsheaders.
 * - Stuurt www.wavemarrow.nl, wavemarrow.com en www.wavemarrow.com door naar https://wavemarrow.nl.
 * - POST /api/aanvraag: contactformulier. Controleert invoer, Turnstile en misbruik,
 *   en slaat de aanvraag op in D1 (binding DB). Wavemarrow HQ haalt aanvragen daar op.
 *
 * Geheimen (secrets): TURNSTILE_SECRET, IP_SALT.
 * Optioneel: NOTIFY (send_email-binding) + NOTIFY_TO voor een mailtje bij elke aanvraag.
 */
import { EmailMessage } from 'cloudflare:email';
import { FILES } from './files.gen.js';

const CANONICAL = 'wavemarrow.nl';
const REDIRECT_HOSTS = new Set(['www.wavemarrow.nl', 'wavemarrow.com', 'www.wavemarrow.com']);
const SOORTEN = new Set(['website', 'eigen-ontwerp', 'web-app', 'app-design', 'onderhoud', 'anders']);
const BUDGETTEN = new Set(['onbekend', 'tot-1000', '1000-2500', '2500-plus']);
const MAX_BODY = 32 * 1024;
const RATE_LIMIT_PER_HOUR = 5;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (REDIRECT_HOSTS.has(url.hostname)) {
      const target = new URL(url.pathname + url.search, `https://${CANONICAL}`);
      return Response.redirect(target.toString(), 301);
    }

    let res;
    try {
      if (url.pathname === '/api/aanvraag') res = await handleAanvraag(request, env, ctx, url);
      else if (url.pathname === '/api/health') res = json({ ok: true });
      else if (url.pathname.startsWith('/api/')) res = json({ ok: false, error: 'Niet gevonden.' }, 404);
      else res = serveStatic(request, url);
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

function serveStatic(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Methode niet toegestaan.', { status: 405, headers: { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' } });
  }
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { path = url.pathname; }
  let key = null;
  if (path.endsWith('/') && FILES[path + 'index.html']) key = path + 'index.html';
  else if (!path.endsWith('/') && FILES[path] && !path.endsWith('.html')) key = path;
  else if (!path.endsWith('/') && FILES[path + '/index.html']) {
    return new Response(null, { status: 307, headers: { location: url.pathname + '/' + url.search } });
  } else if (path.endsWith('/index.html') && FILES[path]) {
    return new Response(null, { status: 307, headers: { location: url.pathname.slice(0, -10) + url.search } });
  }
  const status = key ? 200 : 404;
  if (!key) key = '/404.html';
  const f = FILES[key];
  const headers = new Headers({ 'content-type': f.type, etag: f.etag });
  if (f.type.startsWith('text/html')) headers.set('cache-control', 'public, max-age=0, must-revalidate');
  if (status === 200) {
    const inm = request.headers.get('if-none-match');
    if (inm && inm.split(',').map(x => x.trim()).includes(f.etag)) return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === 'HEAD' ? null : fileBody(key), { status, headers });
}

/* ------------------------------------------------------------------ headers */
function withHeaders(res, url) {
  const out = new Response(res.body, res);
  const h = out.headers;
  const https = url.protocol === 'https:';
  h.set('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "connect-src 'self' https://challenges.cloudflare.com",
    "img-src 'self' data:",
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
  if (out.status === 200 && (p.startsWith('/assets/') || /\.(png|svg|webmanifest)$/.test(p))) {
    const versioned = p.startsWith('/assets/fonts/') || p.startsWith('/assets/img/') || url.searchParams.has('v');
    h.set('Cache-Control', versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
  } else if (p.startsWith('/api/')) {
    h.set('Cache-Control', 'no-store');
  }
  return out;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

/* ------------------------------------------------------------------ formulier */
async function handleAanvraag(request, env, ctx, url) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Gebruik het formulier op /contact/.' }, 405);
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  const fail = (status, error, fields) => (wantsJson ? json({ ok: false, error, fields }, status) : htmlError(status, error));

  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return fail(413, 'Je bericht is te lang. Maak het iets korter.');
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return fail(403, 'Dit formulier kan alleen vanaf de website worden verstuurd.');

  let data;
  try {
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('application/json')) data = await request.json();
    else {
      const fd = await request.formData();
      data = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === 'string'));
    }
  } catch {
    return fail(400, 'Het formulier kon niet worden gelezen. Probeer het opnieuw.');
  }
  const s = k => (typeof data[k] === 'string' ? data[k] : '').trim();

  // Honeypot: echte bezoekers zien dit veld niet. Doe alsof het gelukt is.
  if (s('website')) return wantsJson ? json({ ok: true }) : Response.redirect(new URL('/contact/bedankt/', url).toString(), 303);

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
  if (v.naam.length < 2 || v.naam.length > 100) fields.naam = 'Vul je naam in.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email) || v.email.length > 160) fields.email = 'Vul een geldig e-mailadres in.';
  if (v.telefoon.length > 40 || (v.telefoon && !/^[\d\s()+\-./]{6,40}$/.test(v.telefoon))) fields.telefoon = 'Vul een geldig telefoonnummer in, of laat het leeg.';
  if (v.bedrijf.length > 120) fields.bedrijf = 'Gebruik maximaal 120 tekens.';
  if (!SOORTEN.has(v.soort)) fields.soort = 'Kies waar ik je mee kan helpen.';
  if (!BUDGETTEN.has(v.budget)) fields.budget = 'Kies een budget.';
  if (v.bericht.length < 10) fields.bericht = 'Vertel in een paar woorden waar je mee geholpen wilt worden.';
  if (v.bericht.length > 4000) fields.bericht = 'Je bericht is te lang (maximaal 4000 tekens).';
  if (v.akkoord !== 'ja') fields.akkoord = 'Geef toestemming zodat ik je kan antwoorden.';
  if (Object.keys(fields).length) return fail(400, 'Controleer de gemarkeerde velden.', fields);

  // Spamcontrole met Cloudflare Turnstile.
  if (!env.TURNSTILE_SECRET) {
    console.error('TURNSTILE_SECRET ontbreekt');
    return fail(500, 'Het formulier is tijdelijk niet beschikbaar. Mail gerust naar guyon@wavemarrow.nl.');
  }
  const token = s('cf-turnstile-response');
  if (!token) return fail(400, 'Bevestig nog even dat je geen robot bent (het vakje boven de knop).');
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ts = await verifyTurnstile(env.TURNSTILE_SECRET, token, ip);
  if (!ts) return fail(400, 'De spamcontrole is niet gelukt. Ververs de pagina en probeer het opnieuw.');

  // Misbruik beperken: maximaal een paar aanvragen per uur per (versleuteld) IP-adres.
  const ipHash = await sha256Hex(`${ip}|${env.IP_SALT || 'wavemarrow'}`);
  const now = new Date();
  const since = new Date(now.getTime() - 3600 * 1000).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM aanvragen WHERE ip_hash = ?1 AND created_at > ?2').bind(ipHash, since).first();
  if (recent && recent.n >= RATE_LIMIT_PER_HOUR) return fail(429, 'Je hebt net al een paar aanvragen verstuurd. Probeer het over een uur opnieuw of mail naar guyon@wavemarrow.nl.');

  const pagina = (request.headers.get('referer') || '').slice(0, 300);
  await env.DB.prepare(
    `INSERT INTO aanvragen (created_at, naam, email, telefoon, bedrijf, soort, budget, bericht, pagina, ip_hash, status)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'nieuw')`
  ).bind(now.toISOString(), v.naam, v.email, v.telefoon || null, v.bedrijf || null, v.soort, v.budget, v.bericht, pagina || null, ipHash).run();

  if (env.NOTIFY && env.NOTIFY_TO) ctx.waitUntil(notify(env, v).catch(e => console.error('Mail niet verstuurd', e && e.message)));

  return wantsJson ? json({ ok: true }) : Response.redirect(new URL('/contact/bedankt/', url).toString(), 303);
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

async function notify(env, v) {
  const subject = `Nieuwe aanvraag: ${v.naam}${v.bedrijf ? ' (' + v.bedrijf + ')' : ''}`;
  const text = [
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

function htmlError(status, msg) {
  const body = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aanvraag niet verstuurd · Wavemarrow</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/assets/site.css"></head>
<body><main id="main"><section class="section"><div class="wrap" style="max-width:760px"><div class="success" style="background:#FDECEA;border-color:#F6C9C5">
<h1 style="font-size:clamp(30px,4vw,44px)">Je aanvraag is nog niet verstuurd</h1><p class="lead">${escapeHtml(msg)}</p>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">Terug naar het formulier</a></div></div></div></section></main></body></html>`;
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
