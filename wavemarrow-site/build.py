#!/usr/bin/env python3
"""Bouwt de Wavemarrow-website naar dist/public.

Gebruik:  python3 build.py            (productie)
          LOKAAL=1 python3 build.py   (lokaal testen, met de Turnstile-testsleutel)
"""
import hashlib
import html
import json
import os
import pathlib
import re
import shutil

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
OUT = ROOT / 'dist' / 'public'
SITE = 'https://wavemarrow.nl'
SITE_EN = 'https://wavemarrow.com'
LANG = 'nl'  # 'nl' voor wavemarrow.nl, 'en' voor wavemarrow.com (build_en.py zet dit tijdens het bouwen)
EMAIL_EN = 'guyon@wavemarrow.com'
# Pagina's die in beide talen bestaan: NL-pad -> EN-pad (voor hreflang en de taalknop).
NL_EN = {'/': '/', '/werk/': '/work/', '/prijzen/': '/pricing/', '/contact/': '/contact/', '/privacy/': '/privacy/', '/voorwaarden/': '/terms/'}
EN_NL = {v: k for k, v in NL_EN.items()}
# Turnstile: de echte sleutel voor productie, de testsleutel (slaagt altijd) voor lokaal testen met LOKAAL=1.
SITEKEY = '1x00000000000000000000AA' if os.environ.get('LOKAAL') else os.environ.get('TURNSTILE_SITEKEY', '0x4AAAAAAGaBJu9Cr1Q_EWHS')
EMAIL = 'guyon@wavemarrow.nl'
# Wettelijk verplichte bedrijfsgegevens. Alleen klein in de footer, de voorwaarden en de privacyverklaring.
# De echte nummers staan NIET in deze (openbare) code: de Worker vult deze plaatshouders in vanuit de
# versleutelde Cloudflare-geheimen KVK en BTW_ID (wrangler secret put KVK / BTW_ID).
KVK = '__WM_KVK__'
BTW_ID = '__WM_BTW__'


def legal_ids(lang='nl', sep=' &middot; '):
    """'KVK 12345678 · btw NL…' (Engels: 'KVK 12345678 · VAT NL…'), of '' als er nog niets is ingevuld."""
    parts = []
    if KVK:
        parts.append('KVK ' + KVK)
    if BTW_ID:
        parts.append(('VAT ' if lang == 'en' else 'btw ') + BTW_ID)
    return sep.join(parts)


def legal_sentence(lang='nl'):
    """Zin voor de voorwaarden en privacyverklaring, of '' als er nog niets is ingevuld."""
    parts = []
    if KVK:
        parts.append(f'Dutch Chamber of Commerce (KVK) number {KVK}' if lang == 'en' else f'KVK-nummer {KVK}')
    if BTW_ID:
        parts.append(f'VAT ID {BTW_ID}' if lang == 'en' else f'btw-identificatienummer {BTW_ID}')
    return (' ' + ', '.join(parts) + '.') if parts else ''


UPDATED = '2 december 2026'
INDEXNOW_KEY = '4ed98bba08dbc908fa29ff6a3a2998dd'  # openbare sleutel voor IndexNow (Bing e.a.), staat ook als /<sleutel>.txt op de site
LASTMOD = '2026-12-08'

# Profielen van Wavemarrow elders op het web (Instagram, LinkedIn, Google Bedrijfsprofiel, KVK ...).
# Google gebruikt deze 'sameAs'-links om te snappen dat het allemaal over hetzelfde bedrijf gaat.
# Zet hier alleen echte, openbare URL's van Wavemarrow zelf in.
SAME_AS = [
    'https://www.google.com/maps?cid=17910109199043636209',  # Google Bedrijfsprofiel (gecontroleerd 8 dec 2026)
]
ORG_ID = 'https://wavemarrow.nl/#wavemarrow'  # vaste id van het bedrijf, op .nl en .com hetzelfde


def entity_graph(business):
    """JSON-LD voor de homepage: het bedrijf zelf plus de website, als één samenhangend geheel."""
    en = LANG == 'en'
    site = SITE_EN if en else SITE
    business = dict(business)
    business.update({
        '@id': ORG_ID,
        'alternateName': ['Wavemarrow webdesign', 'Wavemarrow Vlissingen', 'wavemarrow.nl', 'wavemarrow.com'],
        'slogan': 'Websites and apps that work for your business' if en else 'Websites en apps die werken voor je bedrijf',
        'address': {'@type': 'PostalAddress', 'addressLocality': 'Vlissingen', 'addressRegion': 'Zeeland', 'addressCountry': 'NL'},
        'knowsAbout': ['Web design', 'Website development', 'Web apps', 'UI design', 'Local SEO'] if en
                      else ['Webdesign', 'Website laten maken', 'Web-apps', 'UI-design', 'Lokale vindbaarheid in Google'],
        'hasMap': 'https://www.google.com/maps?cid=17910109199043636209',
        'sameAs': [u for u in [SITE + '/', SITE_EN + '/'] if not u.startswith(site)] + SAME_AS,
    })
    website = {'@type': 'WebSite', '@id': site + '/#website', 'url': site + '/', 'name': 'Wavemarrow',
               'alternateName': 'Wavemarrow webdesign', 'inLanguage': 'en' if en else 'nl', 'publisher': {'@id': ORG_ID}}
    data = {'@context': 'https://schema.org', '@graph': [business, website]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'

# ---------------------------------------------------------------- iconen
ICONS = {
    'arrow': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'mail': '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
    'web': '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
    'app': '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    'pen': '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
    'shield': '<path d="M12 3l7 3v6c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    'eye': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'bolt': '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    'tag': '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    'ext': '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'chat': '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    'pin': '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    'calendar': '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    'list': '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    'phone': '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    'image': '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
}


def icon(name, cls=''):
    c = f' class="{cls}"' if cls else ''
    return (f'<svg{c} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')


WAVE_PATH = 'M0 40 C 240 90, 480 -10, 720 40 S 1200 90, 1440 40 L1440 80 L0 80 Z'



def wave_lines(color='#111318', opacity=1.0, width=3):
    d = 'M0 30 C 75 0, 150 0, 225 30 S 375 60, 450 30 S 600 0, 675 30 S 825 60, 900 30'
    return (f'<svg viewBox="0 0 900 60" preserveAspectRatio="none" aria-hidden="true" style="width:100%;height:100%">'
            f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" opacity="{opacity}"/></svg>')


# ---------------------------------------------------------------- afbeeldingen
IMGS = {}


def prepare_images():
    src = SRC / 'static' / 'assets' / 'img'
    dst = OUT / 'assets' / 'img'
    dst.mkdir(parents=True, exist_ok=True)
    for p in sorted(src.glob('*.webp')):
        im = Image.open(p)
        w, h = im.size
        shutil.copy2(p, dst / p.name)
        info = {'src': f'/assets/img/{p.name}', 'w': w, 'h': h, 'srcset': None}
        if w > 900:
            small = p.stem + '-800.webp'
            im.convert('RGB').resize((800, round(h * 800 / w)), Image.LANCZOS).save(dst / small, 'WEBP', quality=76, method=6)
            info['srcset'] = f'/assets/img/{small} 800w, /assets/img/{p.name} {w}w'
        IMGS[p.stem] = info


def img(key, alt, sizes='(max-width: 920px) 100vw, 60vw', lazy=True, cls=''):
    i = IMGS[key]
    extra = f' srcset="{i["srcset"]}" sizes="{sizes}"' if i['srcset'] else ''
    c = f' class="{cls}"' if cls else ''
    load = ' loading="lazy" decoding="async"' if lazy else ' fetchpriority="high"'
    return f'<img src="{i["src"]}"{extra} width="{i["w"]}" height="{i["h"]}" alt="{html.escape(alt)}"{load}{c}>'


def browser(key, alt, url, lazy=True, cls='browser'):
    return (f'<div class="{cls}"><div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span class="url">{url}</span></div>'
            f'{img(key, alt, lazy=lazy)}</div>')


def phone(key, alt, lazy=True):
    return f'<div class="phone">{img(key, alt, sizes="240px", lazy=lazy)}</div>'


# ---------------------------------------------------------------- layout
NAV = [('/werk/', 'Werk'), ('/prijzen/', 'Prijzen'), ('/#werkwijze', 'Werkwijze'), ('/contact/', 'Contact')]
NAV_EN = [('/work/', 'Work'), ('/pricing/', 'Pricing'), ('/#process', 'Process'), ('/contact/', 'Contact')]
ASSET_V = {}


def alternates(path):
    """hreflang-links naar dezelfde pagina in de andere taal."""
    nl = path if LANG == 'nl' else EN_NL.get(path)
    en = NL_EN.get(path) if LANG == 'nl' else path
    if nl is None or en is None:
        return ''
    return (f'<link rel="alternate" hreflang="nl" href="{SITE}{nl}">\n<link rel="alternate" hreflang="en" href="{SITE_EN}{en}">\n'
            f'<link rel="alternate" hreflang="x-default" href="{SITE_EN}{en}">\n')


def head(title, desc, path, extra=''):
    url = (SITE_EN if LANG == 'en' else SITE) + path
    css_v = ASSET_V['site.css']
    locale = 'en_GB' if LANG == 'en' else 'nl_NL'
    return f'''<!doctype html>
<html lang="{LANG}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
{alternates(path)}<meta name="theme-color" content="#F6FAE4">
<meta property="og:type" content="website">
<meta property="og:locale" content="{locale}">
<meta property="og:site_name" content="Wavemarrow">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE_EN if LANG == 'en' else SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/spacegrotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v={css_v}">
{extra}</head>
<body>
<a class="skip" href="#main">{'Skip to content' if LANG == 'en' else 'Naar de inhoud'}</a>
'''


def lang_switch(path):
    if LANG == 'nl':
        return f'<a class="lang" href="{SITE_EN}{NL_EN.get(path, "/")}" hreflang="en" lang="en" aria-label="English website">EN</a>'
    return f'<a class="lang" href="{SITE}{EN_NL.get(path, "/")}" hreflang="nl" lang="nl" aria-label="Nederlandse website">NL</a>'


def header(path):
    en = LANG == 'en'
    links = []
    for href, label in (NAV_EN if en else NAV):
        cur = ' aria-current="page"' if (href == path) else ''
        links.append(f'<a href="{href}"{cur}>{label}</a>')
    return f'''<header class="site-header">
<div class="wrap">
<a class="logo" href="/" aria-label="{'Wavemarrow, go to the homepage' if en else 'Wavemarrow, naar de homepage'}"><span class="logo-tile" aria-hidden="true">w</span><span class="logo-word">wavemarrow</span></a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="{'Open menu' if en else 'Menu openen'}">{icon('menu')}</button>
<nav class="nav" id="site-nav" aria-label="{'Main menu' if en else 'Hoofdmenu'}">
{''.join(links)}
{lang_switch(path)}
<a class="btn btn-ink" href="/contact/">{'Book a free intro call' if en else 'Plan een kennismaking'}</a>
</nav>
</div>
</header>
'''


def footer():
    js_v = ASSET_V['site.js']
    if LANG == 'en':
        tagline = 'Wavemarrow: a web design studio from Vlissingen, the Netherlands. Websites and apps that work for your business, designed and built by Guyon van den Bos for clients anywhere.'
        cols = [('Pages', [('/', 'Home'), ('/work/', 'Work'), ('/pricing/', 'Pricing'), ('/contact/', 'Contact')]),
                ('Services', [('/#services', 'Websites'), ('/#services', 'Web apps'), ('/#services', 'App and UI design'), ('/pricing/#maintenance', 'Care and hosting')])]
        contact = f'<ul><li><a href="mailto:{EMAIL_EN}">{EMAIL_EN}</a></li><li>Reply within one working day</li><li><a href="/contact/">Contact form</a></li><li><a href="{SITE}/" hreflang="nl" lang="nl">Nederlandse website</a></li></ul>'
        bottom = '<span><a href="/terms/">Terms and conditions</a> &middot; <a href="/privacy/">Privacy policy</a> &middot; <button type="button" class="linklike" data-cookie-settings>Cookie settings</button></span>'
        h_contact = 'Contact'
    else:
        tagline = 'Wavemarrow: webdesign uit Vlissingen, Zeeland. Websites en apps die werken voor je bedrijf, ontworpen en gebouwd door Guyon van den Bos voor ondernemers in heel Nederland.'
        cols = [("Pagina's", [('/', 'Home'), ('/werk/', 'Werk'), ('/prijzen/', 'Prijzen'), ('/contact/', 'Contact')]),
                ('Diensten', [('/#diensten', 'Websites en web-apps'), ('/website-laten-maken-vlissingen/', 'Website laten maken in Vlissingen'), ('/website-voor-kappers-en-salons/', 'Websites voor kappers en salons'), ('/website-voor-klus-en-schildersbedrijven/', 'Websites voor klus- en schildersbedrijven'), ('/prijzen/#onderhoud', 'Onderhoud en hosting')])]
        contact = f'<ul><li><a href="mailto:{EMAIL}">{EMAIL}</a></li><li>Reactie binnen één werkdag</li><li><a href="/contact/">Contactformulier</a></li><li><a href="{SITE_EN}/" hreflang="en" lang="en">English website</a></li></ul>'
        bottom = '<span><a href="/voorwaarden/">Algemene voorwaarden</a> &middot; <a href="/privacy/">Privacyverklaring</a> &middot; <button type="button" class="linklike" data-cookie-settings>Cookie-instellingen</button></span>'
        h_contact = 'Contact'
    col_html = ''.join(f'<div>\n<h4>{h}</h4>\n<ul>' + ''.join(f'<li><a href="{u}">{t}</a></li>' for u, t in items) + '</ul>\n</div>\n' for h, items in cols)
    home_label = 'Wavemarrow, go to the homepage' if LANG == 'en' else 'Wavemarrow, naar de homepage'
    return f'''<footer class="site-footer">
<div class="wrap">
<div class="footer-grid">
<div class="footer-brand">
<a class="logo" href="/" aria-label="{home_label}"><span class="logo-tile" aria-hidden="true">w</span><span class="logo-word">wavemarrow</span></a>
<p>{tagline}</p>
</div>
{col_html}<div>
<h4>{h_contact}</h4>
{contact}
</div>
</div>
<div class="footer-bottom">
<span>&copy; <span data-year>2026</span> Wavemarrow &middot; Guyon van den Bos{(' &middot; ' + legal_ids(LANG)) if legal_ids(LANG) else ''}</span>
{bottom}
</div>
</div>
</footer>
<script src="/assets/site.js?v={js_v}" defer></script>
<script src="/assets/consent.js?v={ASSET_V['consent.js']}" defer></script>
</body>
</html>
'''


def page(path, title, desc, body, extra_head=''):
    return head(title, desc, path, extra_head) + header(path) + '<main id="main">\n' + body + '\n</main>\n' + footer()


def cta(title='Benieuwd wat ik voor jou kan maken?', text='Vertel kort wat je zoekt. Ik maak vrijblijvend een eerste voorbeeld, zodat je meteen ziet waar het naartoe gaat.'):
    return f'''<section class="section lime-band" aria-labelledby="cta-title">
<div class="cta-art">{wave_lines('#111318', 0.18, 3)}</div>
<div class="wrap cta">
<div><h2 id="cta-title">{title}</h2><p>{text}</p></div>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">Vraag een gratis voorbeeld aan {icon('arrow')}</a></div>
</div>
</section>'''


def checks(items):
    return '<ul class="checks">' + ''.join(f'<li>{icon("check")}<span>{i}</span></li>' for i in items) + '</ul>'


# ---------------------------------------------------------------- pagina's
def home():
    jsonld = {
        '@context': 'https://schema.org',
        '@type': 'ProfessionalService',
        'name': 'Wavemarrow',
        'url': SITE + '/',
        'email': EMAIL,
        'image': SITE + '/og.png',
        'logo': SITE + '/icon-512.png',
        'description': 'Wavemarrow is een webdesignbureau uit Vlissingen (Zeeland), gerund door Guyon van den Bos. Wavemarrow ontwerpt en bouwt websites, web-apps en app-design voor ondernemers.',
        'founder': {'@type': 'Person', 'name': 'Guyon van den Bos'},
        'areaServed': [{'@type': 'City', 'name': c} for c in ['Vlissingen', 'Middelburg', 'Veere']]
                      + [{'@type': 'AdministrativeArea', 'name': 'Walcheren'}, {'@type': 'State', 'name': 'Zeeland'}, {'@type': 'Country', 'name': 'Nederland'}],
        'makesOffer': [
            {'@type': 'Offer', 'name': 'Website Start (vaste template)', 'price': '495', 'priceCurrency': 'EUR', 'url': SITE + '/prijzen/'},
            {'@type': 'Offer', 'name': 'Website Groei (vaste template)', 'price': '995', 'priceCurrency': 'EUR', 'url': SITE + '/prijzen/'},
            {'@type': 'Offer', 'name': 'Website met eigen ontwerp', 'priceSpecification': {'@type': 'PriceSpecification', 'minPrice': '1750', 'priceCurrency': 'EUR'}, 'url': SITE + '/prijzen/'},
        ],
        'priceRange': '€€',
        'knowsLanguage': ['nl', 'en'],
    }
    ld = entity_graph(jsonld)
    services = [
        ('web', 'Websites', 'Snelle, verzorgde sites die op elke telefoon goed werken en goed vindbaar zijn in Google.',
         ['Template of eigen ontwerp', 'Binnen een week live (template)', 'Koppeling met je boekingssysteem']),
        ('app', 'Web-apps', 'Handige tools in de browser: een boekingsflow, een klantportaal of een eigen dashboard.',
         ['Werkt op telefoon en computer', 'Installeerbaar als app', 'Gebouwd in overzichtelijke stappen']),
        ('pen', 'App- en UI-design', 'Het ontwerp van je app of software: schermen en flows die logisch voelen voor je gebruikers.',
         ['Klikbaar prototype', 'Ontwerp klaar voor ontwikkeling', 'Getest met echte mensen']),
        ('shield', 'Onderhoud en hosting', 'Ik houd je site snel, veilig en actueel, zodat jij er geen omkijken naar hebt.',
         ['Hosting, SSL en back-ups', 'Updates en kleine wijzigingen', 'Vast aanspreekpunt']),
    ]
    CHECK = icon('check')
    svc = ''.join(
        f'<article class="service reveal"><span class="icon-tile">{icon(i)}</span><h3>{t}</h3><p>{d}</p>'
        '<ul>' + ''.join('<li>' + CHECK + '<span>' + x + '</span></li>' for x in items) + '</ul></article>'
        for i, t, d, items in services)
    faq = [
        ('Wat is Wavemarrow?', 'Wavemarrow is een webdesignbureau uit Vlissingen (Zeeland), opgericht door Guyon van den Bos. Wavemarrow ontwerpt en bouwt websites en web-apps voor ondernemers: van kappers en horeca tot klus- en schildersbedrijven. Je kunt kiezen uit een vaste template of een eigen ontwerp, en je krijgt altijd eerst een gratis voorbeeld.'),
        ('Hoe snel staat mijn website online?', 'Een website op basis van een vaste template staat meestal binnen een week live, zodra ik je teksten, logo en foto\'s heb. Een eigen ontwerp duurt doorgaans drie tot zes weken, afhankelijk van de omvang. De planning spreken we vooraf samen af.'),
        ('Wat is het verschil tussen een template en een eigen ontwerp?', 'Een template is een beproefde opbouw die ik in jouw kleuren, lettertype en met je logo zet. Snel en voordelig. Bij een eigen ontwerp begin ik met een leeg vel en ontwerp ik alles specifiek voor jouw bedrijf. Op de <a href="/prijzen/">prijzenpagina</a> zie je precies wat bij welke keuze hoort.'),
        ('Wat kost onderhoud en is dat verplicht?', 'Onderhoud en hosting kosten vanaf € 29 per maand, maandelijks opzegbaar. Daarin zitten hosting, beveiliging, back-ups, updates en kleine wijzigingen tot 30 minuten per maand. Heb je een groter bedrijf of verwacht je elke maand meer aanpassingen, dan spreken we een vast maandbedrag op maat af. Onderhoud is niet verplicht, maar wel zo prettig: je site blijft snel en veilig zonder dat jij er iets voor hoeft te doen.'),
        ('Ben ik eigenaar van mijn website en domeinnaam?', 'Ja. Je domeinnaam staat op jouw naam en de teksten en beelden zijn van jou. Wil je later overstappen, dan help ik je daarbij.'),
        ('Kan ik zelf teksten aanpassen?', 'Kleine wijzigingen regel ik binnen het onderhoud voor je: stuur een mail en het is snel geregeld. Wil je zelf kunnen aanpassen, dan bespreken we samen welke oplossing daarbij past.'),
        ('Werk je alleen voor bedrijven in de buurt?', 'Nee. Ik zit in Vlissingen en kom in Zeeland graag langs, maar ik werk voor ondernemers in heel Nederland en daarbuiten. Op afstand gaat het via een videogesprek, en de werkwijze is precies hetzelfde. Ik werk in het Nederlands en het Engels.'),
    ]
    faq_html = ''.join(f'<details><summary>{q}</summary><div class="answer"><p>{a}</p></div></details>' for q, a in faq)
    body = f'''<section class="hero" aria-labelledby="hero-title">
<div class="wrap hero-grid">
<div>
<span class="eyebrow">Webdesign uit Vlissingen, Zeeland</span>
<h1 id="hero-title">Websites en apps die <span class="mark">werken</span> voor je bedrijf.</h1>
<p class="lead">Wavemarrow is het webdesignbureau van Guyon van den Bos in Vlissingen. Ik ontwerp en bouw snelle, verzorgde websites en web-apps voor ondernemers in heel Nederland. Jij vertelt wat je nodig hebt, ik regel de rest, en ik help je graag verder na de livegang.</p>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">Plan een gratis kennismaking {icon('arrow')}</a><a class="btn btn-line" href="/werk/">Bekijk mijn werk</a></div>
<ul class="hero-points"><li>{icon('check')}Eerst een gratis voorbeeld</li><li>{icon('check')}Vaste prijs vooraf</li><li>{icon('check')}Eén vast aanspreekpunt</li></ul>
</div>
<div class="stage" role="img" aria-label="Twee projecten van Wavemarrow: de website voor We Wok op een laptop en EZsnacks op een telefoon">
{browser('wewok', '', 'ezsnacks.nl/sites/wewok', lazy=False)}
{phone('ezsnacks-m', '', lazy=False)}
<span class="stage-tag">Ontworpen en gebouwd door Guyon</span>
</div>
</div>
</section>
<svg class="wave-divider" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style="background:#F6FAE4"><path d="{WAVE_PATH}" fill="#FFFFFF"/></svg>

<section class="section" id="diensten" aria-labelledby="diensten-title" style="padding-top:clamp(40px,5vw,72px)">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Diensten</span><h2 id="diensten-title">Wat ik voor je kan doen</h2></div>
<p class="lead">Van een eerste website tot een eigen app. Ontwerp, bouw en onderhoud in één hand, zodat jij één aanspreekpunt hebt.</p>
</div>
<div class="services">{svc}</div>
</div>
</section>

<section class="section tint" aria-labelledby="werk-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Eerder werk</span><h2 id="werk-title">Ontworpen en gebouwd door mij</h2></div>
<p class="lead">Een greep uit mijn werk: websites voor lokale ondernemers, web-apps en eigen producten. <a class="link-arrow" href="/werk/">Alle projecten {icon('arrow')}</a></p>
</div>
<div class="work-grid">
<a class="work-card wide reveal" href="/werk/#wewok">
<div class="frame">{img('wewok', 'Website-ontwerp voor We Wok in Stellendam', sizes='(max-width: 920px) 100vw, 1200px')}<span class="badge">Website</span></div>
<div class="work-meta"><h3>We Wok</h3><span>Website voor een afhaalchinees · ontwerpvoorstel</span></div>
<p>Een site voor een Chinees afhaalcentrum met snackbar: je ziet meteen of ze nu open zijn, bekijkt de hele menukaart en belt in één tik.</p>
</a>
<a class="work-card reveal" href="/werk/#ezsnacks">
<div class="frame">{img('ezsnacks', 'EZsnacks: welke snackbars nu open zijn', sizes='(max-width: 920px) 100vw, 600px')}<span class="badge">Web-app</span></div>
<div class="work-meta"><h3>EZsnacks</h3><span>Web-app · eigen product</span></div>
<p>Zie meteen welke snackbars in de buurt nu open zijn, met openingstijden, afstand en menu.</p>
</a>
<a class="work-card reveal" href="/werk/#hq">
<div class="frame">{img('hq', 'Wavemarrow HQ: dashboard met AI-cofounder', sizes='(max-width: 920px) 100vw, 600px')}<span class="badge">Web-app met AI</span></div>
<div class="work-meta"><h3>Wavemarrow HQ</h3><span>Web-app · eigen product</span></div>
<p>Mijn eigen bedrijfsdashboard met een AI-cofounder die leads, offertes en planning bijhoudt.</p>
</a>
</div>
</div>
</section>

<section class="section" aria-labelledby="keuze-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Jouw keuze</span><h2 id="keuze-title">Vaste template of eigen ontwerp?</h2></div>
<p class="lead">Allebei professioneel, snel en goed vindbaar. Het verschil zit in hoe uniek je site moet zijn en hoeveel tijd je hebt.</p>
</div>
<div class="versus">
<article class="option light reveal">
<span class="badge">Vaste template</span>
<h3>Snel en voordelig online</h3>
<p>Een beproefde opbouw die ik in jouw kleuren, lettertype en met je logo zet. Je kiest uit opzetten die ik zelf heb ontworpen en bij elkaar heb getest.</p>
{checks(['Binnen een week live', 'Jouw kleuren, logo en foto\'s', 'Werkt perfect op elke telefoon', 'Vaste, lage prijs'])}
<p class="fit"><strong>Past bij:</strong> kappers, salons, vakmensen en horeca die snel goed online willen staan.</p>
<p class="from">Vanaf<strong>€ 495</strong></p>
</article>
<article class="option dark reveal">
<span class="badge">Eigen ontwerp</span>
<h3>Helemaal van jou</h3>
<p>Ik begin met een leeg vel en ontwerp alles specifiek voor jouw bedrijf. Je ziet en keurt het ontwerp eerst, daarna bouw ik het tot in de details.</p>
{checks(['Uniek ontwerp, vooraf ter goedkeuring', 'Animaties en details op maat', 'Hulp bij teksten en beeld', 'Ruimte voor extra functies'])}
<p class="fit"><strong>Past bij:</strong> bedrijven die willen opvallen of een eigen huisstijl verdienen.</p>
<p class="from">Vanaf<strong>€ 1.750</strong></p>
</article>
</div>
<p style="margin-top:22px"><a class="link-arrow" href="/prijzen/">Bekijk alle prijzen en reken het zelf uit {icon('arrow')}</a></p>
</div>
</section>

<section class="section tint" id="werkwijze" aria-labelledby="werkwijze-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Werkwijze</span><h2 id="werkwijze-title">Zo werk ik</h2></div>
<p class="lead">Helder en zonder verrassingen. Je weet vooraf wat je krijgt, wat het kost en wanneer het klaar is.</p>
</div>
<ol class="steps">
<li class="reveal"><h3>Kennismaken</h3><p>We bespreken je bedrijf, je klanten en wat de site moet opleveren. Gratis en vrijblijvend.</p></li>
<li class="reveal"><h3>Gratis voorbeeld</h3><p>Ik maak een eerste voorbeeld, zodat je meteen ziet hoe je site eruit kan zien. Daarna krijg je een vaste prijs.</p></li>
<li class="reveal"><h3>Ontwerpen en bouwen</h3><p>Ik werk het uit en bouw de site. Jij geeft feedback, ik verwerk het, tot het klopt.</p></li>
<li class="reveal"><h3>Live en verder</h3><p>Je site gaat live. Daarna houd ik hem snel, veilig en actueel, en help ik je verder waar nodig.</p></li>
</ol>
</div>
</section>

<section class="section" aria-labelledby="over-title">
<div class="wrap about">
<aside class="about-card reveal">
<span class="initials" aria-hidden="true">GB</span>
<blockquote>&ldquo;Ik bouw websites zoals ik ze zelf zou willen hebben: snel, duidelijk en zonder gedoe.&rdquo;</blockquote>
<p class="who"><strong>Guyon van den Bos</strong>Web- en app-designer, Wavemarrow</p>
<div class="card-wave">{wave_lines('#D7F75B', 0.9, 3)}</div>
</aside>
<div>
<span class="eyebrow">Over mij</span>
<h2 id="over-title" style="margin-top:14px;max-width:18ch">Eén persoon, van eerste schets tot livegang</h2>
<p class="lead" style="margin-top:20px">Wavemarrow is mijn eigen bedrijf in Vlissingen, ingeschreven bij de KVK. Ik maak websites, web-apps en app-ontwerpen voor ondernemers in Zeeland en de rest van Nederland. Bij Wavemarrow praat je direct met degene die je site ontwerpt en bouwt. Geen accountmanagers of doorverwijzingen: ik ken je project van begin tot eind en blijf ook daarna je aanspreekpunt.</p>
<div class="why-list">
<div class="reveal"><h3><span class="icon-tile">{icon('eye')}</span>Eerst zien, dan beslissen</h3><p>Je krijgt een gratis voorbeeld voordat je iets betaalt. Zo weet je precies waar je ja tegen zegt.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('bolt')}</span>Snel en vindbaar</h3><p>Ik bouw licht en mobiel eerst. Dat maakt je site snel, en snelheid helpt bij Google.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('user')}</span>Eén aanspreekpunt</h3><p>Vragen, wijzigingen of iets nieuws? Je mailt of belt gewoon met mij.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('tag')}</span>Eerlijke, vaste prijzen</h3><p>De prijs staat vast voordat ik begin. Meerwerk alleen als jij dat wilt, en altijd eerst overlegd.</p></div>
</div>
</div>
</div>
</section>

<section class="section tint" aria-labelledby="faq-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Veelgestelde vragen</span><h2 id="faq-title">Goed om te weten</h2></div>
<p class="lead">Staat je vraag er niet bij? <a class="link-arrow" href="/contact/">Stel hem gerust {icon('arrow')}</a></p>
</div>
<div class="faq">{faq_html}</div>
</div>
</section>

{cta()}'''
    return page('/', 'Wavemarrow · Webdesign voor ondernemers in Vlissingen en Zeeland',
                'Wavemarrow is het webdesignbureau van Guyon van den Bos in Vlissingen, Zeeland. Snelle, verzorgde websites en web-apps voor ondernemers in heel Nederland. Vaste template of eigen ontwerp, met een gratis voorbeeld vooraf.',
                body, ld + faq_ld(faq))


def werk():
    def project(pid, flip, media, badge, title, text, facts, links, note=''):
        f = ''.join(f'<dt>{k}</dt><dd>{v}</dd>' for k, v in facts)
        l = ''.join(f'<a class="btn {"btn-ink" if i == 0 else "btn-line"}" href="{u}" target="_blank" rel="noopener">{t} {icon("ext")}</a>' for i, (t, u) in enumerate(links))
        n = f'<p class="note">{note}</p>' if note else ''
        return (f'<article class="project{" flip" if flip else ""}" id="{pid}" aria-labelledby="{pid}-t">'
                f'<div class="project-media reveal">{media}</div>'
                f'<div class="project-body"><span class="badge">{badge}</span><h2 id="{pid}-t">{title}</h2><p>{text}</p>'
                f'<dl class="facts">{f}</dl>{n}{"<div class=" + chr(34) + "btn-row" + chr(34) + ">" + l + "</div>" if l else ""}</div></article>')

    projects = [
        project('wavemarrow', True,
                browser('wavemarrow', 'De homepage van wavemarrow.nl', 'wavemarrow.nl') + phone('wavemarrow-m', 'Een offerte met online akkoord op de telefoon'),
                'Website en web-app', 'Wavemarrow.nl',
                'Deze website. Ontworpen in een eigen stijl met limegroen en een golfmotief, en gebouwd zonder zware frameworks, zodat hij snel laadt. Achter de schermen draait een Cloudflare Worker: het contactformulier is beschermd tegen spam en zet aanvragen direct in Wavemarrow HQ, en klanten geven online akkoord op hun offerte via een persoonlijke link.',
                [('Rol', 'Idee, ontwerp en bouw'), ('Status', 'Live'), ('Techniek', 'Cloudflare Workers, D1, Turnstile')],
                [], 'De offerte op de telefoon is een voorbeeld.'),
        project('wewok', False,
                browser('wewok', 'Homepage van het ontwerp voor We Wok', 'ezsnacks.nl/sites/wewok') + phone('wewok-m', 'Het ontwerp voor We Wok op de telefoon'),
                'Website', 'We Wok',
                'Een website voor We Wok, een Chinees afhaalcentrum met snackbar in Stellendam. Gebouwd om te laten bellen: bovenaan staat live of de zaak nu open is, de hele menukaart staat erop met dezelfde nummers als aan de toonbank, en op de telefoon blijft een balk met bellen en route in beeld. Zonder cookies of tracking, en de eigenaar ziet per week hoeveel mensen de site bekeken, belden of een route planden.',
                [('Rol', 'Ontwerp en bouw'), ('Status', 'Ontwerpvoorstel'), ('Techniek', 'HTML, CSS, JavaScript, Cloudflare')],
                [('Bekijk het ontwerp', 'https://ezsnacks.nl/sites/wewok/')]),
        project('ezsnacks', True,
                browser('ezsnacks', 'EZsnacks op de computer', 'ezsnacks.nl') + phone('ezsnacks-m', 'EZsnacks op de telefoon'),
                'Web-app', 'EZsnacks',
                'Honger? EZsnacks laat in één oogopslag zien welke snackbars in Vlissingen en Middelburg nu open zijn, met openingstijden, afstand, menu en een kaart. Werkt op de telefoon als een app, in het Nederlands en het Engels.',
                [('Rol', 'Idee, ontwerp en bouw'), ('Status', 'Live, eigen product'), ('Techniek', 'Web-app, locatie, Cloudflare')],
                [('Open EZsnacks', 'https://www.ezsnacks.nl/')]),
        project('hq', False,
                browser('hq', 'Wavemarrow HQ: het dagoverzicht', 'wavemarrow-hq', cls='browser full'),
                'Web-app met AI', 'Wavemarrow HQ',
                'Mijn eigen bedrijfsdashboard. Een AI-cofounder plant elke dag mee, schrijft pitches, bouwt demo-sites, maakt content en houdt offertes, cijfers en het groeiplan bij. Aanvragen via deze website komen er direct in binnen.',
                [('Rol', 'Idee, ontwerp en bouw'), ('Status', 'In gebruik, intern'), ('Techniek', 'Web-app, AI, gedeelde database')],
                [], 'De schermafbeelding toont voorbeeldgegevens.'),
        project('lightstrings', True,
                browser('lightstrings', 'Lightstrings: snaren van licht', 'lightstrings', cls='browser full'),
                'Interactieve web-app', 'Lightstrings',
                'Snaren van licht die in de lucht hangen. Bespeel ze met je muis, je vinger of je handen via de webcam. De handtracking draait volledig in de browser: het beeld verlaat je computer niet.',
                [('Rol', 'Idee, ontwerp en bouw'), ('Status', 'Live'), ('Techniek', 'Canvas, Web Audio, handtracking')],
                [('Probeer Lightstrings', 'https://guyonvandenbos.github.io/speeltuin/lightstrings/')]),
        project('vr', False,
                '<div class="work-grid" style="gap:14px">' + browser('gitaar', 'Gitaar VR', 'gitaar-vr', cls='browser full') + browser('piano', 'Piano VR', 'piano-vr', cls='browser full') + '</div>',
                'VR · WebXR', 'Gitaar en piano in VR',
                'Muziekinstrumenten van licht in virtual reality, te bespelen met je eigen handen op de Meta Quest. Bij de gitaar pak je akkoorden op de hals en sla je aan met je andere hand; de piano heeft drie octaven en reageert op hoe hard je aanslaat.',
                [('Rol', 'Idee, ontwerp en bouw'), ('Status', 'Live, te proberen in de browser'), ('Techniek', 'WebXR, 3D, handtracking')],
                [('Gitaar VR', 'https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/gitaar/'), ('Piano VR', 'https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/piano/')]),
    ]
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Eerder werk</span>
<h1 id="page-title">Ontworpen en gebouwd door mij</h1>
<p class="lead">Van websites voor lokale ondernemers tot web-apps en experimenten in VR. Elk project hieronder heb ik zelf bedacht of ontworpen en gebouwd.</p>
</div>
</section>
<svg class="wave-divider" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style="background:#F6FAE4"><path d="{WAVE_PATH}" fill="#FFFFFF"/></svg>
<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Projecten">
<div class="wrap">
{''.join(projects)}
</div>
</section>
{cta('Zal ik ook iets voor jou maken?')}'''
    return page('/werk/', 'Eerder werk · Wavemarrow',
                'Websites, web-apps en VR-projecten ontworpen en gebouwd door Guyon van den Bos: wavemarrow.nl, We Wok, EZsnacks, Wavemarrow HQ, Lightstrings en instrumenten in VR.',
                body)


def prijzen():
    def plan(kind, name, price, text, items, cta_label, href, featured=False, ribbon=''):
        rb = f'<span class="badge ribbon">{ribbon}</span>' if ribbon else ''
        btn = 'btn-lime' if featured else 'btn-ink'
        return (f'<article class="plan{" featured" if featured else ""} reveal">{rb}<span class="kind">{kind}</span><h3>{name}</h3>'
                f'<p class="price{" text" if "€" not in price else ""}">{price}</p><p>{text}</p>{checks(items)}<a class="btn {btn}" href="{href}">{cta_label}</a></article>')

    template_plans = (
        plan('Vaste template', 'Start', '€ 495<small>excl. btw</small>', 'Voor wie snel en voordelig goed online wil staan.',
             ['One-page website met alle belangrijke onderdelen', 'Template in jouw kleuren en met je logo', 'Perfect op telefoon, tablet en computer', 'Contactformulier, route en openingstijden', 'Basis-vindbaarheid in Google', '1 feedbackronde', 'Binnen een week live'],
             'Kies Start', '/contact/?pakket=start')
        + plan('Vaste template', 'Groei', '€ 995<small>excl. btw</small>', 'Voor ondernemers die meer willen vertellen en klanten direct willen laten boeken.',
               ['Tot 5 pagina\'s', 'Alles uit Start', 'Koppeling met je boekingssysteem of WhatsApp', 'Google Bedrijfsprofiel ingericht', 'Vindbaarheid per pagina ingesteld', '2 feedbackrondes', 'Binnen twee weken live'],
               'Kies Groei', '/contact/?pakket=groei', featured=True, ribbon='Aanrader'))
    eigen_plans = (
        plan('Eigen ontwerp', 'Maatwerk', '<span class="from-word">vanaf</span>€ 1.750<small>excl. btw</small>', 'Een volledig eigen ontwerp, helemaal afgestemd op jouw bedrijf.',
             ['Uniek ontwerp, vooraf ter goedkeuring', 'Tot 7 pagina\'s', 'Animaties en details op maat', 'Hulp bij teksten en beeld', 'Google Bedrijfsprofiel ingericht', '3 feedbackrondes', 'Planning in overleg'],
             'Vraag een voorstel aan', '/contact/?pakket=maatwerk')
        + plan('Eigen ontwerp', 'Web-app of app-design', 'Op aanvraag', 'Een boekingstool, klantportaal, dashboard of het ontwerp van je app.',
               ['Gratis kennismaking en advies', 'Vaste prijs na een korte intake', 'Eerst een klikbaar prototype', 'Bouw in overzichtelijke stappen', 'Ook alleen ontwerp mogelijk'],
               'Bespreek je idee', '/contact/?pakket=app'))
    extras = [
        ('Extra pagina', 'bovenop je pakket', '€ 95'),
        ('Teksten schrijven', 'per pagina', '€ 60'),
        ('Tweede taal', 'bijvoorbeeld Engels', '€ 195'),
        ('Logo opfrissen', 'strakker en scherp op elk scherm', '€ 150'),
        ('Google Bedrijfsprofiel', 'bij Start; inbegrepen bij de rest', '€ 75'),
        ('Onderhoud en hosting', 'maandelijks opzegbaar, meer werk op maat', 'vanaf € 29 p/m'),
    ]
    extras_html = ''.join(f'<div class="extra reveal"><b>{n}<span>{s}</span></b><span class="p">{p}</span></div>' for n, s, p in extras)

    def choice(val, name, sub, checked=False):
        return (f'<label class="choice"><input type="radio" name="basis" value="{val}"{" checked" if checked else ""}>'
                f'<span><b>{name}</b><em>{sub}</em></span></label>')

    def addon(id_, title, sub, price, checked=False):
        return (f'<label class="addon" for="{id_}"><input type="checkbox" id="{id_}"{" checked" if checked else ""}>'
                f'<span class="t"><b>{title}</b><em>{sub}</em></span><span class="p"{" id=" + chr(34) + "gbpPrice" + chr(34) if id_ == "optGbp" else ""}>{price}</span></label>')

    compare_rows = [
        ('Ontwerp', 'Beproefde opbouw in jouw stijl', 'Volledig nieuw, alleen voor jou'),
        ('Ontwerp vooraf zien', 'Gratis voorbeeld', 'Gratis voorbeeld en ontwerp ter goedkeuring'),
        ('Pagina\'s', '1 (Start) of tot 5 (Groei)', 'Tot 7, meer in overleg'),
        ('Doorlooptijd', '1 tot 2 weken', '3 tot 6 weken'),
        ('Animaties en details op maat', '–', '<span class="yes">Ja</span>'),
        ('Hulp bij teksten en beeld', 'Als extra', '<span class="yes">Inbegrepen</span>'),
        ('Werkt op elke telefoon', '<span class="yes">Ja</span>', '<span class="yes">Ja</span>'),
        ('Vindbaar in Google', '<span class="yes">Ja</span>', '<span class="yes">Ja</span>'),
        ('Prijs', 'Vanaf € 495', 'Vanaf € 1.750'),
    ]
    table = ''.join(f'<tr><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>' for a, b, c in compare_rows)
    faq = [
        ('Zijn er bijkomende kosten?', 'Alleen als je daar zelf voor kiest, zoals extra pagina\'s of teksten. Hosting en onderhoud kosten vanaf € 29 per maand en zijn maandelijks opzegbaar. Je domeinnaam registreer je zelf of ik regel het op jouw naam; dat kost meestal een paar euro per jaar.'),
        ('Hoe gaat de betaling?', 'Je betaalt 50% bij akkoord op de offerte en 50% bij oplevering. Alle prijzen zijn exclusief 21% btw.'),
        ('Wat als ik meer wil dan in het pakket zit?', 'Dan zeg ik dat vooraf en krijg je eerst een prijs. Meerwerk doe ik nooit zonder overleg.'),
        ('Kan ik later overstappen van template naar eigen ontwerp?', 'Ja. Je teksten, beelden en domein neem je mee. Ik reken dan alleen het verschil voor het ontwerp en de extra pagina\'s.'),
    ]
    faq_html = ''.join(f'<details><summary>{q}</summary><div class="answer"><p>{a}</p></div></details>' for q, a in faq)
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Prijzen</span>
<h1 id="page-title">Duidelijke prijzen, vooraf afgesproken</h1>
<p class="lead">Kies een vaste template als je snel en voordelig online wilt, of een eigen ontwerp als je site helemaal van jou moet zijn. Je ziet altijd eerst een gratis voorbeeld en weet vooraf precies wat het kost.</p>
</div>
</section>
<svg class="wave-divider" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style="background:#F6FAE4"><path d="{WAVE_PATH}" fill="#FFFFFF"/></svg>

<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Pakketten">
<div class="wrap plans-wrap">
<div><p class="group-label">Vaste template</p><p class="group-sub">Snel live in jouw kleuren, met je logo.</p><div class="plans">{template_plans}</div></div>
<div><p class="group-label">Eigen ontwerp</p><p class="group-sub">Ontworpen vanaf een leeg vel.</p><div class="plans">{eigen_plans}</div></div>
</div>
<div class="wrap"><p style="margin-top:20px;color:var(--muted);font-size:15px">Alle prijzen zijn exclusief 21% btw. Betaling: 50% bij akkoord, 50% bij oplevering.</p></div>
</section>

<section class="section tint" id="extras" aria-labelledby="extras-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Extra's</span><h2 id="extras-title">Precies wat je nodig hebt</h2></div>
<p class="lead">Breid je pakket uit met losse onderdelen. Je betaalt alleen voor wat je gebruikt.</p>
</div>
<div class="extras">{extras_html}</div>
</div>
</section>

<section class="section" id="calculator" aria-labelledby="calc-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Prijsopbouw</span><h2 id="calc-title">Reken het zelf uit</h2></div>
<p class="lead">Stel je website samen en zie direct wat het kost. Dit is een indicatie; na de kennismaking krijg je een vaste prijs.</p>
</div>
<form class="calc" id="calc" aria-label="Prijscalculator">
<div class="calc-form">
<fieldset><legend>1. Kies je basis</legend><div class="choice-row">
{choice('start', 'Start', 'Template · 1 pagina · € 495')}
{choice('groei', 'Groei', 'Template · 5 pagina\'s · € 995', True)}
{choice('maatwerk', 'Eigen ontwerp', '7 pagina\'s · vanaf € 1.750')}
</div></fieldset>
<fieldset><legend>2. Extra's</legend>
<div class="addon count"><span></span><span class="t"><b>Extra pagina's</b><em>€ 95 per pagina</em></span><span class="stepper"><button type="button" data-step="-1" aria-label="Eén pagina minder">&minus;</button><output id="extraPages" aria-live="polite">0</output><button type="button" data-step="1" aria-label="Eén pagina meer">+</button></span></div>
{addon('optTeksten', 'Teksten schrijven', '€ 60 per pagina', '+ € 60 p/p')}
{addon('optTaal', 'Tweede taal', 'Bijvoorbeeld Engels', '+ € 195')}
{addon('optLogo', 'Logo opfrissen', 'Strakker en scherp op elk scherm', '+ € 150')}
{addon('optGbp', 'Google Bedrijfsprofiel inrichten', 'Zodat je goed in Google Maps staat', '+ € 75')}
</fieldset>
<fieldset><legend>3. Na de livegang</legend>
{addon('optOnderhoud', 'Onderhoud en hosting', 'Hosting, updates, back-ups en kleine wijzigingen', 'vanaf € 29 p/m', True)}
</fieldset>
</div>
<aside class="summary" aria-live="polite">
<h3>Jouw indicatie</h3>
<ul id="sumLines"><li><span>Groei (5 pagina's)</span><span>€ 995</span></li></ul>
<div class="total">
<span class="big" id="sumExcl">€ 995</span>
<div class="row"><span>eenmalig, excl. btw</span></div>
<div class="row"><span>Btw 21%</span><b id="sumBtw">€ 208,95</b></div>
<div class="row"><span>Totaal incl. btw</span><b id="sumIncl">€ 1.203,95</b></div>
<div class="row"><span>Daarna</span><b id="sumMaand">vanaf € 29 per maand</b></div>
</div>
<a class="btn btn-lime" id="calcCta" href="/contact/?pakket=groei">Vraag deze offerte aan {icon('arrow')}</a>
<p class="fine">Indicatie op basis van je keuzes. De vaste prijs spreken we af na een gratis kennismaking.</p>
</aside>
</form>
</div>
</section>

<section class="section tint" id="onderhoud" aria-labelledby="onderhoud-title">
<div class="wrap about">
<aside class="about-card reveal">
<span class="badge" style="align-self:flex-start">Onderhoud en hosting</span>
<p style="font-family:var(--display);font-weight:700;font-size:56px;letter-spacing:-0.04em;line-height:1;color:var(--lime)"><span style="font-size:18px;color:var(--muted-d);font-weight:500;letter-spacing:0">vanaf </span>€ 29<span style="font-size:18px;color:var(--muted-d);font-weight:500;letter-spacing:0"> per maand</span></p>
<p style="color:var(--muted-d)">Maandelijks opzegbaar. Exclusief btw. Groter bedrijf of meer wijzigingen per maand? Dan een vast bedrag op maat.</p>
<div class="card-wave">{wave_lines('#D7F75B', 0.9, 3)}</div>
</aside>
<div>
<span class="eyebrow">Na de livegang</span>
<h2 id="onderhoud-title" style="margin-top:14px">Geen omkijken naar je site</h2>
<p class="lead" style="margin-top:20px;margin-bottom:28px">Een website is nooit helemaal af. Met onderhoud blijft hij snel, veilig en actueel, en heb je altijd iemand die meedenkt.</p>
{checks(['Snelle hosting met SSL-certificaat', 'Updates en beveiliging', 'Dagelijkse back-ups', 'Kleine wijzigingen tot 30 minuten per maand', 'Hulp per mail, reactie binnen één werkdag'])}
</div>
</div>
</section>

<section class="section" aria-labelledby="vergelijk-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Vergelijken</span><h2 id="vergelijk-title">Template of eigen ontwerp naast elkaar</h2></div>
<p class="lead">Twijfel je? Vraag gerust advies. Ik zeg je eerlijk wat bij jouw bedrijf past.</p>
</div>
<div class="table-wrap"><table class="compare"><thead><tr><th scope="col">Onderdeel</th><th scope="col">Vaste template</th><th scope="col">Eigen ontwerp</th></tr></thead><tbody>{table}</tbody></table></div>
</div>
</section>

<section class="section tint" aria-labelledby="pfaq-title">
<div class="wrap">
<div class="section-head"><div><span class="eyebrow">Vragen over prijzen</span><h2 id="pfaq-title">Goed om te weten</h2></div></div>
<div class="faq">{faq_html}</div>
</div>
</section>
{cta('Klaar voor een website die werkt?', 'Plan een gratis kennismaking. Je krijgt een eerste voorbeeld en een vaste prijs, zonder verplichtingen.')}'''
    return page('/prijzen/', 'Prijzen · Wavemarrow',
                'Websites vanaf € 495 met een vaste template, of een eigen ontwerp vanaf € 1.750. Bekijk wat bij elk pakket hoort en reken je prijs zelf uit.',
                body)


def contact():
    soorten = [('website', 'Website'), ('eigen-ontwerp', 'Eigen ontwerp'), ('web-app', 'Web-app'), ('app-design', 'App-design'), ('onderhoud', 'Onderhoud'), ('anders', 'Iets anders')]
    chips = ''.join(f'<label class="chip"><input type="radio" name="soort" value="{v}"{" checked" if v == "website" else ""}><span>{l}</span></label>' for v, l in soorten)
    budgetten = [('onbekend', 'Weet ik nog niet'), ('tot-1000', 'Tot € 1.000'), ('1000-2500', '€ 1.000 – € 2.500'), ('2500-plus', 'Meer dan € 2.500')]
    opts = ''.join(f'<option value="{v}">{l}</option>' for v, l in budgetten)
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Contact</span>
<h1 id="page-title">Vertel me over je plannen</h1>
<p class="lead">Laat je gegevens achter en vertel kort wat je zoekt. Ik reageer binnen één werkdag, en maak daarna graag vrijblijvend een eerste voorbeeld.</p>
</div>
</section>
<svg class="wave-divider" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style="background:#F6FAE4"><path d="{WAVE_PATH}" fill="#FFFFFF"/></svg>
<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Contactformulier">
<div class="wrap contact-grid">
<div>
<form class="form" id="contactForm" action="/api/aanvraag" method="post" novalidate>
<div class="form-row">
<div class="field"><label for="f-naam">Naam</label><input class="input" id="f-naam" name="naam" autocomplete="name" required maxlength="100"></div>
<div class="field"><label for="f-email">E-mailadres</label><input class="input" id="f-email" name="email" type="email" autocomplete="email" required maxlength="160"></div>
</div>
<div class="form-row">
<div class="field"><label for="f-tel">Telefoon <span class="opt">(optioneel)</span></label><input class="input" id="f-tel" name="telefoon" type="tel" autocomplete="tel" maxlength="40"></div>
<div class="field"><label for="f-bedrijf">Bedrijf <span class="opt">(optioneel)</span></label><input class="input" id="f-bedrijf" name="bedrijf" autocomplete="organization" maxlength="120"></div>
</div>
<fieldset class="field"><legend>Waar kan ik je mee helpen?</legend><div class="chips">{chips}</div></fieldset>
<div class="field"><label for="f-budget">Budget <span class="opt">(indicatie)</span></label><select class="select" id="f-budget" name="budget">{opts}</select></div>
<div class="field"><label for="f-bericht">Je bericht</label><textarea class="textarea" id="f-bericht" name="bericht" required maxlength="4000" placeholder="Bijvoorbeeld: ik heb een kapsalon en wil dat klanten online een afspraak kunnen maken."></textarea></div>
<div class="hp" aria-hidden="true"><label for="f-website">Laat dit veld leeg</label><input id="f-website" name="website" tabindex="-1" autocomplete="off"></div>
<label class="consent field" for="f-akkoord"><input type="checkbox" id="f-akkoord" name="akkoord" value="ja" required><span>Ik ga ermee akkoord dat Wavemarrow mijn gegevens gebruikt om op mijn aanvraag te reageren, zoals beschreven in de <a href="/privacy/">privacyverklaring</a>.</span></label>
<div class="turnstile-wrap"><div class="cf-turnstile" data-sitekey="{SITEKEY}" data-language="nl" data-theme="light" data-size="flexible"></div></div>
<p class="form-status err" id="formStatus" role="alert" tabindex="-1" hidden></p>
<div><button class="btn btn-ink" id="sendBtn" type="submit">Verstuur mijn aanvraag {icon('arrow')}</button></div>
</form>
<div class="success" id="formDone" tabindex="-1" hidden>
<span class="tick">{icon('check')}</span>
<h2 style="font-size:clamp(28px,3vw,38px)">Bedankt, <span id="doneName">je aanvraag is binnen</span>!</h2>
<p>Je aanvraag is goed aangekomen. Ik lees hem persoonlijk en reageer binnen één werkdag. Je hoort van me via het e-mailadres dat je hebt opgegeven.</p>
<p><a class="link-arrow" href="/werk/">Bekijk intussen mijn werk {icon('arrow')}</a></p>
</div>
</div>
<aside class="side-card">
<h3>Wat er daarna gebeurt</h3>
<ol>
<li><span><b>Ik reageer binnen één werkdag</b>Met een paar vragen of een voorstel voor een kort gesprek.</span></li>
<li><span><b>Kennismaking</b>Telefonisch, via video of op locatie. Gratis en vrijblijvend.</span></li>
<li><span><b>Gratis voorbeeld en vaste prijs</b>Je ziet eerst hoe je site wordt en weet precies wat het kost.</span></li>
</ol>
<div><p style="color:var(--muted-d);font-size:15px;margin-bottom:6px">Liever mailen?</p><a class="mail" href="mailto:{EMAIL}">{EMAIL}</a></div>
</aside>
</div>
</section>'''
    extra = '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>\n'
    return page('/contact/', 'Contact · Wavemarrow',
                'Neem contact op met Wavemarrow voor een website, web-app of app-design. Reactie binnen één werkdag en een gratis voorbeeld vooraf.',
                body, extra)


def bedankt():
    body = f'''<section class="section" aria-labelledby="page-title">
<div class="wrap" style="max-width:820px">
<div class="success">
<span class="tick">{icon('check')}</span>
<h1 id="page-title" style="font-size:clamp(34px,4.5vw,54px)">Bedankt, je aanvraag is binnen!</h1>
<p class="lead">Ik lees hem persoonlijk en reageer binnen één werkdag via het e-mailadres dat je hebt opgegeven.</p>
<div class="btn-row"><a class="btn btn-ink" href="/werk/">Bekijk mijn werk {icon('arrow')}</a><a class="btn btn-line" href="/">Naar de homepage</a></div>
</div>
</div>
</section>'''
    return page('/contact/bedankt/', 'Bedankt · Wavemarrow', 'Je aanvraag is ontvangen.', body,
                '<meta name="robots" content="noindex">\n')


def privacy():
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Privacy</span>
<h1 id="page-title">Privacyverklaring</h1>
<p class="lead">Hoe Wavemarrow omgaat met je gegevens. Kort samengevat: ik gebruik alleen wat nodig is om je te helpen, en ik meet alleen met je toestemming.</p>
</div>
</section>
<section class="section" aria-label="Privacyverklaring">
<div class="wrap prose">
<h2>Wie ben ik</h2>
<p>Wavemarrow is het bedrijf van Guyon van den Bos.{legal_sentence('nl')} Ik ben verantwoordelijk voor de verwerking van je persoonsgegevens zoals in deze verklaring beschreven. Je bereikt me via <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
<h2>Welke gegevens ik verwerk</h2>
<p>Als je het contactformulier invult, ontvang ik de gegevens die je zelf opgeeft: je naam, e-mailadres, en als je die invult je telefoonnummer, bedrijfsnaam, je keuzes en je bericht.</p>
<p>Om misbruik en spam tegen te gaan sla ik bij een aanvraag ook een versleutelde, niet terug te herleiden code van je IP-adres op. Het IP-adres zelf bewaar ik niet.</p>
<h2>Waarvoor ik ze gebruik</h2>
<ul>
<li>Om op je aanvraag te reageren en contact met je te houden over je project.</li>
<li>Om een voorstel of offerte te maken en, als je klant wordt, de opdracht uit te voeren.</li>
</ul>
<p>Ik gebruik je gegevens niet voor nieuwsbrieven of reclame, en ik verkoop ze nooit aan anderen.</p>
<h2>Grondslag</h2>
<p>Ik verwerk je gegevens op basis van je toestemming (het vinkje in het formulier, en voor advertentiecookies je keuze in de cookiemelding) en, als we samenwerken, omdat dat nodig is voor het voorbereiden en uitvoeren van de overeenkomst.</p>
<h2>Hoe lang ik ze bewaar</h2>
<p>Aanvragen die niet tot een opdracht leiden, bewaar ik maximaal twee jaar na het laatste contact. Gegevens die nodig zijn voor de administratie, zoals facturen, bewaar ik zeven jaar, omdat de wet dat verplicht.</p>
<h2>Wie ze nog meer verwerkt</h2>
<p>Deze website draait bij Cloudflare. Cloudflare host de site, beschermt hem tegen aanvallen, controleert met Turnstile of een formulier door een mens is ingevuld en bewaart de aanvragen in een database. Cloudflare verwerkt deze gegevens alleen in mijn opdracht.</p>
<h2 id="cookies">Cookies en advertenties</h2>
<p>Ik adverteer via Google Ads. Alleen als je in de cookiemelding op <em>Accepteren</em> klikt, laadt deze site de Google-tag. Google plaatst dan cookies waarmee ik kan meten of iemand via een advertentie op de site kwam en daarna een aanvraag verstuurde. Ik zie daarin geen namen of e-mailadressen, alleen aantallen. Ik gebruik geen persoonlijke advertenties (remarketing) en geen bezoekersstatistieken die je volgen.</p>
<p>Klik je op <em>Weigeren</em>, of maak je geen keuze, dan gaat er niets naar Google. Je keuze bewaar ik in je eigen browser. Je kunt hem altijd wijzigen via <button type="button" class="linklike" data-cookie-settings>Cookie-instellingen</button>, ook onderaan elke pagina. Google verwerkt deze gegevens volgens het <a href="https://policies.google.com/privacy?hl=nl" target="_blank" rel="noopener">privacybeleid van Google</a>; de cookies verlopen na maximaal 90 dagen.</p>
<p>De spamcontrole van Turnstile gebruikt technische gegevens van je browser alleen om te bepalen of je een mens bent.</p>
<h2>Je rechten</h2>
<p>Je mag je gegevens altijd inzien, laten corrigeren of laten verwijderen, en je kunt bezwaar maken tegen het gebruik ervan. Ook kun je je toestemming intrekken. Stuur daarvoor een mail naar <a href="mailto:{EMAIL}">{EMAIL}</a>; ik reageer binnen een maand.</p>
<p>Ben je niet tevreden over hoe ik met je gegevens omga, dan kun je een klacht indienen bij de <a href="https://autoriteitpersoonsgegevens.nl" target="_blank" rel="noopener">Autoriteit Persoonsgegevens</a>.</p>
<h2>Wijzigingen</h2>
<p>Deze verklaring kan veranderen als de site verandert. De laatste versie staat altijd op deze pagina. Laatst bijgewerkt: {UPDATED}.</p>
</div>
</section>'''
    return page('/privacy/', 'Privacyverklaring · Wavemarrow',
                'Hoe Wavemarrow omgaat met je persoonsgegevens: welke gegevens, waarvoor, hoe lang en wat je rechten zijn.', body)


# ---------------------------------------------------------------- landingspagina's (vindbaarheid)
WERKGEBIED = ['Vlissingen', 'Oost- en West-Souburg', 'Middelburg', 'Arnemuiden', 'Koudekerke', 'Zoutelande', 'Westkapelle', 'Domburg', 'Veere', 'Serooskerke']


def faq_ld(faq):
    data = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}} for q, a in faq]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'


def crumbs_ld(path, name):
    data = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': name, 'item': SITE + path}]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'


def landing(path, title, desc, eyebrow, h1, lead, why_title, why, example, offer_title, offer_text, faq, extra_html='', crumb=''):
    cards = ''.join(f'<article class="service reveal"><span class="icon-tile">{icon(ic)}</span><h3>{t}</h3><p>{x}</p></article>' for ic, t, x in why)
    faq_html = ''.join(f'<details><summary>{q}</summary><div class="answer"><p>{a}</p></div></details>' for q, a in faq)
    ex = ''
    if example:
        media, badge, etitle, etext, link = example
        btn = f'<div class="btn-row"><a class="btn btn-line" href="{link[1]}">{link[0]} {icon("arrow")}</a></div>' if link else ''
        ex = f'''<section class="section tint" aria-labelledby="ex-title">
<div class="wrap">
<article class="project" aria-labelledby="ex-title"><div class="project-media reveal">{media}</div>
<div class="project-body"><span class="badge">{badge}</span><h2 id="ex-title">{etitle}</h2><p>{etext}</p>{btn}</div></article>
</div>
</section>'''
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">{eyebrow}</span>
<h1 id="page-title">{h1}</h1>
<p class="lead">{lead}</p>
<div class="btn-row" style="margin-top:28px"><a class="btn btn-ink" href="/contact/">Vraag een gratis voorbeeld aan {icon('arrow')}</a><a class="btn btn-line" href="/prijzen/">Bekijk de prijzen</a></div>
</div>
</section>
<section class="section" aria-labelledby="why-title">
<div class="wrap">
<div class="section-head"><div><h2 id="why-title">{why_title}</h2></div></div>
<div class="services three">{cards}</div>
</div>
</section>
{ex}
<section class="section" aria-labelledby="offer-title">
<div class="wrap about">
<div>
<span class="eyebrow">Wat het kost</span>
<h2 id="offer-title" style="margin-top:14px">{offer_title}</h2>
<p class="lead" style="margin-top:20px">{offer_text}</p>
<div class="btn-row" style="margin-top:24px"><a class="btn btn-ink" href="/prijzen/">Alle pakketten en de calculator {icon('arrow')}</a></div>
</div>
<div>
{checks(['Start: one-page website, € 495', 'Groei: tot 5 pagina\'s met boekingskoppeling, € 995', 'Eigen ontwerp: volledig op maat, vanaf € 1.750', 'Onderhoud en hosting: vanaf € 29 per maand', 'Altijd eerst een gratis voorbeeld', 'Alle prijzen excl. btw'])}
{extra_html}
</div>
</div>
</section>
<section class="section tint" aria-labelledby="lfaq-title">
<div class="wrap">
<div class="section-head"><div><span class="eyebrow">Veelgestelde vragen</span><h2 id="lfaq-title">Goed om te weten</h2></div></div>
<div class="faq">{faq_html}</div>
</div>
</section>
{cta()}'''
    return page(path, title, desc, body, faq_ld(faq) + crumbs_ld(path, crumb or h1))


def lokaal():
    gebied = ', '.join(WERKGEBIED[:-1]) + ' en ' + WERKGEBIED[-1]
    return landing(
        '/website-laten-maken-vlissingen/',
        'Website laten maken in Vlissingen · Wavemarrow',
        'Een website laten maken in Vlissingen, Middelburg of elders op Walcheren? Wavemarrow ontwerpt en bouwt snelle websites voor lokale ondernemers, vanaf € 495. Eerst een gratis voorbeeld.',
        'Vlissingen en Walcheren', 'Een website laten maken in Vlissingen',
        'Voor ondernemers in Vlissingen, Middelburg en de rest van Walcheren. Persoonlijk, snel en voor een vaste prijs. Je spreekt mij direct, en we kunnen gewoon afspreken in de buurt.',
        'Waarom een webdesigner uit de buurt',
        [('chat', 'Persoonlijk contact', 'Je spreekt mij, geen accountmanager of callcenter. Liever face-to-face? Dan spreken we af bij jou in de zaak of ergens op Walcheren.'),
         ('pin', 'Lokaal vindbaar', 'Klanten zoeken op "kapper Vlissingen" of "schilder Middelburg". Ik richt je site en je Google Bedrijfsprofiel daarop in, zodat je in die zoekresultaten opduikt.'),
         ('bolt', 'Snel online', 'Met een vast pakket staat je site meestal binnen een week live. Eerst zie je een gratis voorbeeld, zodat je weet waar je aan begint.')],
        (browser('wewok', 'Het ontwerp voor We Wok in Stellendam', 'ezsnacks.nl/sites/wewok') + phone('ezsnacks-m', 'EZsnacks op de telefoon'),
         'Gemaakt in de buurt', 'Voor ondernemers in de regio',
         'Voor We Wok in Stellendam ontwierp ik een site waar je meteen ziet of de zaak open is en in één tik belt. En met EZsnacks zie je in één oogopslag welke snackbars in Vlissingen en Middelburg nu open zijn.',
         ('Bekijk al mijn werk', '/werk/')),
        'Een vaste prijs, vooraf duidelijk',
        'Een website laten maken hoeft niet duur te zijn. Je kiest een vaste template of een eigen ontwerp, en je weet vooraf precies wat het kost.',
        [('Wat kost een website laten maken in Vlissingen?', 'Een one-page website met een vaste template kost € 495, een site tot 5 pagina\'s met boekingskoppeling € 995, en een volledig eigen ontwerp vanaf € 1.750 (alle prijzen excl. btw). Met de <a href="/prijzen/#calculator">calculator</a> reken je je eigen prijs uit.'),
         ('In welke plaatsen werk je?', f'In heel Walcheren: {gebied}. Daarbuiten werk ik ook graag, dan doen we het overleg online of telefonisch.'),
         ('Hoe snel staat mijn website online?', 'Met het pakket Start meestal binnen een week, met Groei binnen twee weken. Een eigen ontwerp plannen we samen, afhankelijk van de omvang.'),
         ('Word ik dan beter gevonden in Google?', 'Ik bouw elke site snel, mobielvriendelijk en met de juiste titels en beschrijvingen per pagina. Bij Groei en Eigen ontwerp richt ik ook je Google Bedrijfsprofiel in, zodat je verschijnt als iemand in de buurt zoekt. Een plek bovenaan kan niemand garanderen, maar met deze basis maak je een goede kans.'),
         ('Kunnen we ook gewoon afspreken?', 'Zeker. Ik kom graag langs om je bedrijf te leren kennen, of we drinken ergens in de buurt een kop koffie. Online kan natuurlijk ook.'),
         ('Ik heb al een website. Kun je die vernieuwen?', 'Ja. Ik bekijk eerst wat er goed gaat en wat beter kan, en maak dan een voorstel. Je domeinnaam en e-mailadressen houd je gewoon.')],
        crumb='Website laten maken in Vlissingen')


def kappers():
    return landing(
        '/website-voor-kappers-en-salons/',
        'Website voor je kapsalon, nagelstudio of salon · Wavemarrow',
        'Een website voor je kapsalon, barbershop, nagelstudio of beautysalon. Met je prijslijst, online boeken via je eigen boekingssysteem en een belknop op de telefoon. Vanaf € 495.',
        'Kappers, barbiers en salons', 'Een website voor je kapsalon of salon',
        'Een site waar klanten je prijzen zien en meteen een afspraak maken. Met het boekingssysteem dat je al gebruikt, zoals Salonized, Treatwell of Fresha, gewoon erin.',
        'Wat een salonsite moet kunnen',
        [('calendar', 'Direct boeken', 'Bij elke behandeling een knop naar je boekingssysteem. Klanten boeken \'s avonds op de bank, jij hoeft niet op te nemen.'),
         ('list', 'Je prijslijst, overzichtelijk', 'Alle behandelingen met prijzen, netjes per categorie. Geen vragen meer over wat een kleuring kost.'),
         ('phone', 'Gemaakt voor de telefoon', 'Een vaste balk onderin met bellen, WhatsApp en afspraak maken, want de meeste klanten bekijken je site op hun telefoon.')],
        (browser('wewok', 'Het ontwerp voor We Wok', 'ezsnacks.nl/sites/wewok') + phone('wewok-m', 'Het ontwerp voor We Wok op de telefoon'),
         'Voorbeeld', 'We Wok',
         'Geen salon, wel hetzelfde idee: een ontwerp voor een afhaalchinees in Stellendam met de volledige prijslijst, live zien of de zaak open is en een vaste belbalk op de telefoon. Voor jouw salon komt daar online boeken bij elke behandeling bij.',
         ('Bekijk het project', '/werk/#wewok')),
        'Voor elke salon een passend pakket',
        'Voor een kleine salon of thuisstudio is Start vaak genoeg. Wil je je behandelingen per pagina uitleggen en je boekingssysteem gekoppeld hebben, dan past Groei.',
        [('Ik sta al op Fresha of Treatwell. Heb ik dan nog een website nodig?', 'Een boekingsplatform is handig, maar daar sta je tussen andere salons. Met een eigen site vinden klanten jou onder je eigen naam, zie je er professioneler uit en houd je de regie. Je boekingsknop blijft gewoon werken.'),
         ('Kun je mijn boekingssysteem koppelen?', 'Ja, de meeste systemen hebben een eigen boekingslink of widget. Die zet ik bij je behandelingen en in de knoppen op je site.'),
         ('Wat kost een website voor een salon?', 'Start kost € 495 en Groei € 995 (excl. btw). Een volledig eigen ontwerp kan vanaf € 1.750. Onderhoud en hosting zijn vanaf € 29 per maand.'),
         ('Kan ik zelf mijn prijzen aanpassen?', 'Stuur een berichtje en ik pas het aan. Met onderhoud zitten kleine wijzigingen tot 30 minuten per maand bij de prijs in.'),
         ('Kun je ook foto\'s van mijn werk laten zien?', 'Ja, met een galerij of je Instagram-foto\'s. Zo zien nieuwe klanten meteen wat je kunt.')],
        crumb='Websites voor kappers en salons')


def vakmensen():
    return landing(
        '/website-voor-klus-en-schildersbedrijven/',
        'Website voor je klus- of schildersbedrijf · Wavemarrow',
        'Een website voor je klusbedrijf, schildersbedrijf of aannemersbedrijf. Laat je werk zien met projectfoto\'s en krijg offerteaanvragen direct in je mail. Vanaf € 495.',
        'Klusbedrijven, schilders en aannemers', 'Een website voor je klus- of schildersbedrijf',
        'Laat zien wat je maakt, en krijg aanvragen rechtstreeks in je mail in plaats van via een platform waar je per klus betaalt.',
        'Wat een vakmanssite moet kunnen',
        [('image', 'Je werk laat zich zien', 'Projectfoto\'s, het liefst voor en na. Niets overtuigt een klant zo snel als werk dat je al eerder hebt gedaan.'),
         ('mail', 'Aanvragen direct bij jou', 'Een offerteformulier dat vraagt wat jij wilt weten, zoals de klus, de plaats en foto\'s. De aanvraag komt meteen in je mail.'),
         ('pin', 'Gevonden in je regio', 'Je diensten en werkgebied duidelijk op je site en in Google, zodat je opduikt als iemand zoekt op "schilder Vlissingen".')],
        None,
        'Een vaste prijs, zonder verrassingen',
        'Voor de meeste vakmensen is Groei de beste keuze: een pagina per dienst, een projectenpagina en een offerteformulier. Wil je klein beginnen, dan kan het ook met Start.',
        [('Ik krijg al klussen via Werkspot. Waarom een eigen site?', 'Op een platform betaal je vaak per aanvraag en sta je naast je concurrenten. Met een eigen site komen klanten rechtstreeks bij jou en betaal je niets per aanvraag.'),
         ('Wat kost een website voor een klusbedrijf?', 'Start kost € 495 en Groei € 995 (excl. btw). Een volledig eigen ontwerp kan vanaf € 1.750. Onderhoud en hosting zijn vanaf € 29 per maand.'),
         ('Kan ik zelf nieuwe projectfoto\'s toevoegen?', 'Stuur ze me, dan zet ik ze erop. Met onderhoud zit dat bij kleine wijzigingen in. Wil je het echt zelf doen, dan kan ik een eenvoudige beheeromgeving bouwen; dat bespreken we vooraf.'),
         ('Ik heb geen tijd om teksten te schrijven.', 'Geen probleem. Ik kan de teksten voor je schrijven op basis van een kort gesprek. Dat kost € 60 per pagina.'),
         ('Werk je ook buiten Vlissingen?', 'Ja, in heel Walcheren en daarbuiten. Overleg kan bij je langs, telefonisch of online.')],
        crumb='Websites voor klus- en schildersbedrijven')


def voorwaarden():
    art = [
        ('1. Wie, wat en wanneer', [
            'Deze voorwaarden gelden voor alle offertes, opdrachten en diensten van Wavemarrow, het bedrijf van Guyon van den Bos ("ik"), gevestigd in Vlissingen.' + legal_sentence('nl') + ' "Jij" is de klant die mij een opdracht geeft.',
            'Afspraken die afwijken van deze voorwaarden gelden alleen als we ze schriftelijk of per e-mail hebben vastgelegd. Algemene voorwaarden van de klant gelden niet.',
        ]),
        ('2. Offertes en totstandkoming', [
            'Een offerte is vrijblijvend en geldig tot de datum die erop staat. Staat er geen datum, dan is hij 30 dagen geldig.',
            'De opdracht komt tot stand zodra je akkoord geeft: online via de akkoordknop op de offertepagina, per e-mail of met je handtekening. Je naam en het tijdstip van je online akkoord gelden als bewijs.',
            'Prijzen zijn in euro en exclusief btw, tenzij anders vermeld.',
        ]),
        ('3. Uitvoering en planning', [
            'Ik voer de opdracht zo goed mogelijk uit, met de zorg die je van een vakman mag verwachten. Genoemde termijnen zijn een richtlijn en geen fatale termijn.',
            "Jij zorgt op tijd voor wat ik nodig heb, zoals teksten, foto's, logo's en toegang tot bijvoorbeeld je domein of boekingssysteem. Komt dat later, dan schuift de planning mee.",
            'Hoeveel feedbackrondes er bij je project horen, staat in het pakket of de offerte. Extra rondes of wijzigingen buiten de offerte spreek ik vooraf met je af, tegen een vaste prijs of mijn uurtarief.',
        ]),
        ('4. Oplevering', [
            'Na de laatste feedbackronde zet ik de website live. Heb je binnen 14 dagen na oplevering geen fouten gemeld, dan geldt de site als geaccepteerd.',
            'Fouten die ik heb gemaakt en die je binnen die 14 dagen meldt, los ik kosteloos op.',
        ]),
        ('5. Betaling', [
            'Je betaalt 50% bij akkoord en 50% bij oplevering, tenzij in de offerte anders staat. De betaaltermijn is 14 dagen na de factuurdatum.',
            'Onderhoud en hosting factureer ik per maand vooraf. Ze zijn maandelijks opzegbaar, met ingang van de volgende maand.',
            'Betaal je niet op tijd, dan stuur ik eerst een herinnering. Blijft betaling daarna uit, dan mag ik het werk en de hosting opschorten tot er betaald is, en kan ik de wettelijke rente en incassokosten in rekening brengen.',
        ]),
        ('6. Eigendom en gebruik', [
            'Na volledige betaling mag je de website en het ontwerp onbeperkt gebruiken voor je eigen bedrijf, en draag ik de rechten op het maatwerk dat ik speciaal voor jou heb gemaakt aan je over.',
            'Templates, codebibliotheken, lettertypes en afbeeldingen van derden vallen onder hun eigen licenties. Die rechten blijven bij de makers; jij krijgt het gebruiksrecht.',
            'Ik mag het project tonen in mijn portfolio, tenzij je liever niet hebt dat ik dat doe.',
        ]),
        ('7. Jouw content', [
            "Je bent zelf verantwoordelijk voor de teksten, foto's en andere materialen die je aanlevert, en ervoor dat je ze mag gebruiken. Je vrijwaart mij tegen claims van anderen daarover.",
        ]),
        ('8. Hosting en onderhoud', [
            'Bij onderhoud en hosting zorg ik dat je site online, veilig en up-to-date blijft, met dagelijkse back-ups en kleine wijzigingen tot 30 minuten per maand. Grotere wijzigingen spreek ik vooraf met je af.',
            'Ik streef naar een site die altijd bereikbaar is, maar ik kan geen ononderbroken werking garanderen, omdat ik afhankelijk ben van hostingpartijen zoals Cloudflare.',
        ]),
        ('9. Aansprakelijkheid', [
            'Mijn aansprakelijkheid is beperkt tot het bedrag dat je voor de opdracht hebt betaald, met als maximum wat ik je in de laatste 12 maanden heb gefactureerd. Ik ben niet aansprakelijk voor indirecte schade, zoals gemiste omzet.',
            'Deze beperking geldt niet bij opzet of grove nalatigheid.',
        ]),
        ('10. Privacy', [
            'Als ik voor jou persoonsgegevens verwerk, bijvoorbeeld van bezoekers die een formulier op je site invullen, doe ik dat alleen in jouw opdracht en volgens de AVG. Hoe ik met je eigen gegevens omga, staat in de <a href="/privacy/">privacyverklaring</a>.',
        ]),
        ('11. Tussentijds stoppen en bedenktijd', [
            'Stop je een opdracht tussentijds, dan betaal je het werk dat ik al heb gedaan en de kosten die ik al heb gemaakt.',
            'Ben je consument (geen bedrijf) en geef je online akkoord, dan heb je 14 dagen bedenktijd. Vraag je mij in die periode al te beginnen, dan betaal je bij herroeping het deel dat ik al heb uitgevoerd.',
        ]),
        ('12. Recht en geschillen', [
            'Op alle afspraken is Nederlands recht van toepassing. Komen we er samen niet uit, dan legt de bevoegde rechter in het arrondissement Zeeland-West-Brabant het geschil voor.',
        ]),
    ]
    blocks = ''.join(f'<h2>{t}</h2>' + ''.join(f'<p>{x}</p>' for x in ps) for t, ps in art)
    body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Afspraken</span>
<h1 id="page-title">Algemene voorwaarden</h1>
<p class="lead">Duidelijke afspraken, in gewone taal. Deze voorwaarden horen bij elke offerte en opdracht van Wavemarrow.</p>
</div>
</section>
<section class="section" aria-label="Algemene voorwaarden">
<div class="wrap prose">
{blocks}
<p class="small" style="margin-top:32px">Versie van {UPDATED}. Vragen over deze voorwaarden? Mail naar <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
</div>
</section>'''
    return page('/voorwaarden/', 'Algemene voorwaarden · Wavemarrow',
                'De algemene voorwaarden van Wavemarrow: offertes, akkoord, oplevering, betaling, eigendom, onderhoud en aansprakelijkheid.', body)


def akkoord_template():
    """Sjabloon voor /akkoord/<token>. De Worker vult <!--AKKOORD--> met de offerte."""
    return page('/akkoord/', 'Offerte · Wavemarrow', 'Bekijk je offerte van Wavemarrow en geef online akkoord.', '<!--AKKOORD-->',
                '<meta name="robots" content="noindex, nofollow">\n')


def notfound():
    body = f'''<section class="section" aria-labelledby="page-title">
<div class="wrap notfound">
<p class="code" aria-hidden="true">4<span>0</span>4</p>
<h1 id="page-title" style="font-size:clamp(32px,4vw,48px)">Deze pagina bestaat niet (meer)</h1>
<p class="lead">Misschien is de link verouderd of zit er een typfout in het adres. Via de homepage vind je alles terug.</p>
<div class="btn-row"><a class="btn btn-ink" href="/">Naar de homepage {icon('arrow')}</a><a class="btn btn-line" href="/contact/">Neem contact op</a></div>
</div>
</section>'''
    return page('/404', 'Pagina niet gevonden · Wavemarrow', 'Deze pagina bestaat niet.', body,
                '<meta name="robots" content="noindex">\n')


# ---------------------------------------------------------------- bouwen
def write(rel, content):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding='utf-8')


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    static = SRC / 'static'
    for p in static.rglob('*'):
        if p.is_file() and 'img' not in p.relative_to(static).parts:
            dst = OUT / p.relative_to(static)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)
    for name in ('site.css', 'site.js', 'consent.js'):
        ASSET_V[name] = hashlib.sha256((static / 'assets' / name).read_bytes()).hexdigest()[:10]
    prepare_images()
    pages = {
        'index.html': home(),
        'werk/index.html': werk(),
        'prijzen/index.html': prijzen(),
        'contact/index.html': contact(),
        'contact/bedankt/index.html': bedankt(),
        'privacy/index.html': privacy(),
        'voorwaarden/index.html': voorwaarden(),
        'website-laten-maken-vlissingen/index.html': lokaal(),
        'website-voor-kappers-en-salons/index.html': kappers(),
        'website-voor-klus-en-schildersbedrijven/index.html': vakmensen(),
        '_tpl/akkoord.html': akkoord_template(),
        '404.html': notfound(),
    }
    # Engelse versie voor wavemarrow.com (in dist/public/en/)
    global LANG
    import build_en
    LANG = 'en'
    try:
        pages.update(build_en.pages(__import__(__name__)))
    finally:
        LANG = 'nl'
    for rel, content in pages.items():
        assert '{' not in re.sub(r'<script type="application/ld\+json">.*?</script>', '', content, flags=re.S).replace('{{', ''), rel
        write(rel, content)
    urls = ['/', '/werk/', '/prijzen/', '/website-laten-maken-vlissingen/', '/website-voor-kappers-en-salons/', '/website-voor-klus-en-schildersbedrijven/', '/contact/', '/voorwaarden/', '/privacy/']
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + ''.join(f'  <url><loc>{SITE}{u}</loc><lastmod>{LASTMOD}</lastmod></url>\n' for u in urls) + '</urlset>\n')
    write(f'{INDEXNOW_KEY}.txt', INDEXNOW_KEY)
    write('robots.txt', f'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /akkoord/\n\nSitemap: {SITE}/sitemap.xml\n')
    write('en/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + ''.join(f'  <url><loc>{SITE_EN}{u}</loc><lastmod>{LASTMOD}</lastmod></url>\n' for u in build_en.EN_URLS) + '</urlset>\n')
    write('en/robots.txt', f'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /accept/\n\nSitemap: {SITE_EN}/sitemap.xml\n')
    write(f'en/{INDEXNOW_KEY}.txt', INDEXNOW_KEY)
    write('site.webmanifest', json.dumps({
        'name': 'Wavemarrow', 'short_name': 'Wavemarrow', 'start_url': '/', 'display': 'standalone',
        'background_color': '#FFFFFF', 'theme_color': '#F6FAE4',
        'icons': [{'src': '/icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': '/icon-512.png', 'sizes': '512x512', 'type': 'image/png'}],
    }, indent=2))
    write_bundle()
    total = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'Gebouwd: {len(list(OUT.rglob("*.html")))} pagina\'s, {len([p for p in OUT.rglob("*") if p.is_file()])} bestanden, {total // 1024} KB')


TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
    '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
}
TEXT_EXT = {'.html', '.css', '.js', '.svg', '.xml', '.txt', '.webmanifest'}


def write_bundle():
    """Zet alle bestanden van dist/public in worker/files.gen.js, zodat de Worker ze zelf uitlevert."""
    import base64
    entries = {}
    for p in sorted(OUT.rglob('*')):
        if not p.is_file():
            continue
        rel = '/' + p.relative_to(OUT).as_posix()
        ext = p.suffix.lower()
        if ext not in TYPES:
            raise SystemExit(f'Onbekend bestandstype: {rel}')
        data = p.read_bytes()
        etag = '"' + hashlib.sha256(data).hexdigest()[:20] + '"'
        e = {'type': TYPES[ext], 'etag': etag}
        if ext in TEXT_EXT:
            e['text'] = data.decode('utf-8')
        else:
            e['b64'] = base64.b64encode(data).decode('ascii')
        entries[rel] = e
    js = '// Gegenereerd door build.py; niet met de hand aanpassen.\nexport const FILES = ' + json.dumps(entries, ensure_ascii=False).replace('</', '<\\/') + ';\n'
    (ROOT / 'worker' / 'files.gen.js').write_text(js, encoding='utf-8')


if __name__ == '__main__':
    main()
