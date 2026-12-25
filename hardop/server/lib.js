/* Rekenen en versleutelen voor de meldingen. Alleen losse functies, zodat ze zonder server te testen zijn. */
const te = new TextEncoder();
export const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const un64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const join = (...p) => { const o = new Uint8Array(p.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of p) { o.set(a, i); i += a.length; } return o; };

/* ---------- tijd ---------- */
/* Plaatselijke datum en tijd van een moment, als getallen in UTC zodat je ermee kunt rekenen. */
function local(ts, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(ts).map(x => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}
export const localDay = (ts, tz) => new Date(local(ts, tz)).toISOString().slice(0, 10);
/* Het eerstvolgende moment na `from` waarop het daar `time` is. Klopt ook rond zomer- en wintertijd. */
export function nextAt(time, tz, from) {
  const [h, m] = time.split(":").map(Number), day = new Date(local(from, tz));
  for (let add = 0; ; add++) {
    const want = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + add, h, m);
    let ts = want; for (let i = 0; i < 2; i++) ts = want - (local(ts, tz) - ts);
    if (ts > from) return ts;
  }
}

/* ---------- teksten ---------- */
export const MONSTERS = { en: ["The What-If", "The Tomorrow", "The Mind Reader", "The Replay", "The Perfectionist", "The Shrinker", "The Comparer", "The Excuse"], nl: ["De Wat-als", "De Morgen", "De Gedachtelezer", "De Herhaling", "De Perfectionist", "De Krimper", "De Vergelijker", "De Smoes"] };
const TEXTS = {
  nl: [["Tijd om iets te zeggen", "Eén zin tegen iemand telt al."], ["Bolt staat klaar", "Kies een kleine quest. Bibberen mag."], ["Twee minuten?", "Zo lang duurt een les."], ["Je stem wil even naar buiten", "Praat een minuut hardop. Niemand luistert mee."], ["Eerst gokken, dan doen", "Hoe eng lijkt je quest van vandaag? Kijk daarna of het klopte."], ["Mello heeft een vraag", "Wie heb jij al een tijd niet gesproken?"], ["Oefen een lastig gesprek", "Foute antwoorden zijn hier gratis."], ["In het dorp is het stil", "Verdien wat noten en maak een plek wakker."], ["Klein is ook goed", "Zeg vandaag als eerste goedemorgen of goedenavond."]],
  en: [["Time to say something", "One sentence to one person counts."], ["Bolt is ready", "Pick a small quest. Shaky is fine."], ["Two minutes?", "That's how long a lesson takes."], ["Your voice wants out", "Talk out loud for a minute. Nobody is listening in."], ["Guess first, then do it", "How scary does today's quest look? Then see if you were right."], ["Mello has a question", "Who haven't you talked to in a while?"], ["Practise an awkward chat", "Wrong answers are free here."], ["It's quiet in town", "Earn a few notes and wake up a place."], ["Small is good too", "Be the first to say good morning or good evening today."]],
};
const HELLO = { nl: ["Meldingen staan aan", "Je hoort alleen iets op dagen dat je nog niet hebt geoefend."], en: ["Notifications are on", "You only hear from me on days you haven't practised yet."] };
/* Eén tekst per dag. Op maandag het nieuwe monster, dat in de app volgens dezelfde telling wisselt. */
export function message(day, lang) {
  const n = Math.round(Date.parse(day + "T00:00:00Z") / 864e5);
  if ((n + 3) % 7 === 0) { const m = MONSTERS[lang][monsterOf(n)]; return lang === "nl" ? [`Nieuw monster: ${m}`, "Alles wat je deze week oefent, maakt het zwakker."] : [`New monster: ${m}`, "Everything you practise this week makes it weaker."]; }
  return TEXTS[lang][n % TEXTS[lang].length];
}
export const monsterOf = n => (Math.floor((n + 3) / 7) % 8 + 8) % 8;
export const hello = lang => HELLO[lang];

/* ---------- invoer ---------- */
const HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
/* Alleen adressen van echte meldingsdiensten, zodat deze server nooit iets naar een willekeurige site stuurt. */
export function goodEndpoint(v) { try { const u = new URL(v); return typeof v === "string" && v.length < 1000 && u.protocol === "https:" && !u.port && !u.username && HOSTS.test(u.hostname); } catch { return false; } }
export function clean(b) {
  if (!b || typeof b !== "object" || !goodEndpoint(b.endpoint) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) || typeof b.tz !== "string" || b.tz.length > 60) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: b.tz }); if (un64(b.p256dh).length !== 65 || un64(b.p256dh)[0] !== 4 || un64(b.auth).length !== 16) return null; } catch { return null; }
  return { endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth, time: b.time, tz: b.tz, lang: b.lang === "nl" ? "nl" : "en", done: /^\d{4}-\d\d-\d\d$/.test(b.done) ? b.done : "" };
}

/* ---------- versleutelen (RFC 8291) en ondertekenen (RFC 8292) ---------- */
const EC = { name: "ECDH", namedCurve: "P-256" };
async function hkdf(salt, key, info, n) { return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), n * 8)); }
export async function encrypt(text, p256dh, auth, fixed = {}) { // fixed: alleen voor de test met het voorbeeld uit de RFC
  const ua = un64(p256dh), pair = fixed.pair || await crypto.subtle.generateKey(EC, true, ["deriveBits"]), salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(un64(auth), secret, join(te.encode("WebPush: info\0"), ua, pub), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv: await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12) }, key, join(te.encode(text), Uint8Array.of(2)));
  return join(salt, Uint8Array.of(0, 0, 16, 0, 65), pub, new Uint8Array(body));
}
export async function vapid(endpoint, jwk, sub, now) {
  const part = o => b64(te.encode(JSON.stringify(o))), head = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub });
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head));
  return `vapid t=${head}.${b64(sig)}, k=${b64(join(Uint8Array.of(4), un64(jwk.x), un64(jwk.y)))}`;
}
