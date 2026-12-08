"""Engelse versie van de Wavemarrow-website (wavemarrow.com).

build.py roept pages(b) aan met zichzelf als module, nadat b.LANG op 'en' is gezet.
De pagina's komen in dist/public/en/ en de Worker levert ze uit op wavemarrow.com.
"""
import json
import re

CALC_NAMES = {'start': 'Start', 'groei': 'Growth', 'maatwerk': 'Custom design'}


def pages(b):
    icon, checks, browser, phone, img, page = b.icon, b.checks, b.browser, b.phone, b.img, b.page
    SITE, EMAIL, WAVE = b.SITE_EN, b.EMAIL_EN, b.WAVE_PATH

    def faq_block(faq):
        return ''.join(f'<details><summary>{q}</summary><div class="answer"><p>{a}</p></div></details>' for q, a in faq)

    def faq_ld(faq):
        data = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}} for q, a in faq]}
        return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'

    def cta(title='Curious what I could build for you?', text='Tell me briefly what you are looking for. I will make a first design for free, so you can see right away where it is heading.'):
        return f'''<section class="section lime-band" aria-labelledby="cta-title">
<div class="cta-art">{b.wave_lines('#111318', 0.18, 3)}</div>
<div class="wrap cta">
<div><h2 id="cta-title">{title}</h2><p>{text}</p></div>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">Get a free first design {icon('arrow')}</a></div>
</div>
</section>'''

    wave_div = f'<svg class="wave-divider" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style="background:#F6FAE4"><path d="{WAVE}" fill="#FFFFFF"/></svg>'

    # ------------------------------------------------------------ home
    def home():
        jsonld = {
            '@context': 'https://schema.org', '@type': 'ProfessionalService', 'name': 'Wavemarrow',
            'url': SITE + '/', 'email': EMAIL, 'image': SITE + '/og.png', 'logo': SITE + '/icon-512.png',
            'description': 'Wavemarrow is a web design studio from Vlissingen (Zeeland, the Netherlands), run by Guyon van den Bos. Wavemarrow designs and builds websites, web apps and app designs for businesses.',
            'founder': {'@type': 'Person', 'name': 'Guyon van den Bos'},
            'address': {'@type': 'PostalAddress', 'addressLocality': 'Vlissingen', 'addressCountry': 'NL'},
            'areaServed': [{'@type': 'Country', 'name': 'Netherlands'}, {'@type': 'Place', 'name': 'Worldwide'}],
            'makesOffer': [
                {'@type': 'Offer', 'name': 'Website Start (template)', 'price': '495', 'priceCurrency': 'EUR', 'url': SITE + '/pricing/'},
                {'@type': 'Offer', 'name': 'Website Growth (template)', 'price': '995', 'priceCurrency': 'EUR', 'url': SITE + '/pricing/'},
                {'@type': 'Offer', 'name': 'Custom-designed website', 'priceSpecification': {'@type': 'PriceSpecification', 'minPrice': '1750', 'priceCurrency': 'EUR'}, 'url': SITE + '/pricing/'},
            ],
            'priceRange': '€€', 'knowsLanguage': ['en', 'nl'],
        }
        ld = b.entity_graph(jsonld)
        services = [
            ('web', 'Websites', 'Fast, polished sites that work on every phone and are easy to find on Google.',
             ['Template or custom design', 'Live within a week (template)', 'Connected to your booking system']),
            ('app', 'Web apps', 'Useful tools in the browser: a booking flow, a customer portal or your own dashboard.',
             ['Works on phone and desktop', 'Installable as an app', 'Built in clear, manageable steps']),
            ('pen', 'App and UI design', 'The design of your app or software: screens and flows that feel obvious to your users.',
             ['Clickable prototype', 'Design ready for development', 'Tested with real people']),
            ('shield', 'Care and hosting', 'I keep your site fast, secure and up to date, so you never have to think about it.',
             ['Hosting, SSL and backups', 'Updates and small changes', 'One point of contact']),
        ]
        CHECK = icon('check')
        svc = ''.join(
            f'<article class="service reveal"><span class="icon-tile">{icon(i)}</span><h3>{t}</h3><p>{d}</p>'
            '<ul>' + ''.join('<li>' + CHECK + '<span>' + x + '</span></li>' for x in items) + '</ul></article>'
            for i, t, d, items in services)
        faq = [
            ('What is Wavemarrow?', 'Wavemarrow is a web design studio from Vlissingen in Zeeland, the Netherlands, founded by Guyon van den Bos. Wavemarrow designs and builds websites and web apps for businesses, from salons and restaurants to tradespeople. You choose a proven template or a custom design, and you always get a free first design before you pay.'),
            ('Do you work with clients outside the Netherlands?', 'Yes. I am based in Vlissingen, but most of the work happens online anyway. We talk over a video call, you see every design in your browser, and the site goes live wherever your customers are. I work in English and Dutch.'),
            ('How quickly will my website be online?', "A website based on a template is usually live within a week once I have your texts, logo and photos. A custom design typically takes three to six weeks, depending on the size. We agree on the schedule up front."),
            ('What is the difference between a template and a custom design?', 'A template is a proven layout that I set up in your colours and fonts, with your logo. Fast and affordable. With a custom design I start from a blank page and design everything specifically for your business. The <a href="/pricing/">pricing page</a> shows exactly what comes with each option.'),
            ('What does maintenance cost, and is it required?', 'Care and hosting start at €29 per month, cancellable monthly. That covers hosting, security, backups, updates and small changes of up to 30 minutes a month. Larger businesses that need more changes every month get a fixed monthly price that fits. Maintenance is optional, but it keeps your site fast and secure without you having to do a thing.'),
            ('Do I own my website and domain name?', 'Yes. Your domain is registered in your name and the texts and images are yours. If you ever want to move, I will help you.'),
        ]
        body = f'''<section class="hero" aria-labelledby="hero-title">
<div class="wrap hero-grid">
<div>
<span class="eyebrow">Web design from Vlissingen, NL</span>
<h1 id="hero-title">Websites and apps that <span class="mark">work</span> for your business.</h1>
<p class="lead">Wavemarrow is the web design studio of Guyon van den Bos. I design and build fast, polished websites and web apps for businesses, from my base in Vlissingen, the Netherlands, for clients anywhere. You tell me what you need, I take care of the rest, and I'm happy to keep helping after launch.</p>
<div class="btn-row"><a class="btn btn-ink" href="/contact/">Book a free intro call {icon('arrow')}</a><a class="btn btn-line" href="/work/">See my work</a></div>
<ul class="hero-points"><li>{icon('check')}A free first design</li><li>{icon('check')}Fixed price up front</li><li>{icon('check')}One point of contact</li></ul>
</div>
<div class="stage" role="img" aria-label="Two Wavemarrow projects: the website for We Wok on a laptop and EZsnacks on a phone">
{browser('wewok', '', 'ezsnacks.nl/sites/wewok', lazy=False)}
{phone('ezsnacks-m', '', lazy=False)}
<span class="stage-tag">Designed and built by Guyon</span>
</div>
</div>
</section>
{wave_div}

<section class="section" id="services" aria-labelledby="services-title" style="padding-top:clamp(40px,5vw,72px)">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Services</span><h2 id="services-title">What I can do for you</h2></div>
<p class="lead">From a first website to your own app. Design, build and care in one pair of hands, so you always have one point of contact.</p>
</div>
<div class="services">{svc}</div>
</div>
</section>

<section class="section tint" aria-labelledby="work-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Selected work</span><h2 id="work-title">Designed and built by me</h2></div>
<p class="lead">A selection: websites for local businesses, web apps and products of my own. <a class="link-arrow" href="/work/">All projects {icon('arrow')}</a></p>
</div>
<div class="work-grid">
<a class="work-card wide reveal" href="/work/#wewok">
<div class="frame">{img('wewok', 'Website design for We Wok in Stellendam', sizes='(max-width: 920px) 100vw, 1200px')}<span class="badge">Website</span></div>
<div class="work-meta"><h3>We Wok</h3><span>Website for a Chinese takeaway · design proposal</span></div>
<p>A site for a Chinese takeaway and snack bar: see straight away whether they're open, browse the full menu and call in one tap.</p>
</a>
<a class="work-card reveal" href="/work/#ezsnacks">
<div class="frame">{img('ezsnacks', 'EZsnacks: which snack bars are open right now', sizes='(max-width: 920px) 100vw, 600px')}<span class="badge">Web app</span></div>
<div class="work-meta"><h3>EZsnacks</h3><span>Web app · own product</span></div>
<p>See at a glance which snack bars nearby are open right now, with opening hours, distance and menu.</p>
</a>
<a class="work-card reveal" href="/work/#hq">
<div class="frame">{img('hq', 'Wavemarrow HQ: a dashboard with an AI co-founder', sizes='(max-width: 920px) 100vw, 600px')}<span class="badge">Web app with AI</span></div>
<div class="work-meta"><h3>Wavemarrow HQ</h3><span>Web app · own product</span></div>
<p>My own business dashboard, with an AI co-founder that keeps track of leads, quotes and planning.</p>
</a>
</div>
</div>
</section>

<section class="section" aria-labelledby="choice-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Your choice</span><h2 id="choice-title">Template or custom design?</h2></div>
<p class="lead">Both are professional, fast and easy to find. The difference is how unique your site needs to be and how much time you have.</p>
</div>
<div class="versus">
<article class="option light reveal">
<span class="badge">Template</span>
<h3>Online quickly and affordably</h3>
<p>A proven layout set up in your colours and fonts, with your logo. You choose from layouts I designed and tested myself.</p>
{checks(['Live within a week', 'Your colours, logo and photos', 'Works perfectly on every phone', 'Fixed, low price'])}
<p class="fit"><strong>A good fit for:</strong> salons, trades, cafés and shops that want a solid online presence fast.</p>
<p class="from">From<strong>€495</strong></p>
</article>
<article class="option dark reveal">
<span class="badge">Custom design</span>
<h3>Entirely yours</h3>
<p>I start from a blank page and design everything specifically for your business. You see and approve the design first, then I build it down to the details.</p>
{checks(['Unique design, approved up front', 'Tailored animations and details', 'Help with copy and imagery', 'Room for extra features'])}
<p class="fit"><strong>A good fit for:</strong> businesses that want to stand out or deserve their own identity.</p>
<p class="from">From<strong>€1,750</strong></p>
</article>
</div>
<p style="margin-top:22px"><a class="link-arrow" href="/pricing/">See all prices and work it out yourself {icon('arrow')}</a></p>
</div>
</section>

<section class="section tint" id="process" aria-labelledby="process-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Process</span><h2 id="process-title">How I work</h2></div>
<p class="lead">Clear and without surprises. You know up front what you get, what it costs and when it will be ready, wherever you are.</p>
</div>
<ol class="steps">
<li class="reveal"><h3>Get to know each other</h3><p>We talk about your business, your customers and what the site needs to achieve. Free, by video call or in person.</p></li>
<li class="reveal"><h3>Free first design</h3><p>I make a first design so you can see right away what your site could look like. Then you get a fixed price.</p></li>
<li class="reveal"><h3>Design and build</h3><p>I work it out and build the site. You give feedback, I process it, until it is right.</p></li>
<li class="reveal"><h3>Launch and beyond</h3><p>Your site goes live. After that I keep it fast, secure and up to date, and help you wherever needed.</p></li>
</ol>
</div>
</section>

<section class="section" aria-labelledby="about-title">
<div class="wrap about">
<aside class="about-card reveal">
<span class="initials" aria-hidden="true">GB</span>
<blockquote>&ldquo;I build websites the way I would want them myself: fast, clear and without hassle.&rdquo;</blockquote>
<p class="who"><strong>Guyon van den Bos</strong>Web and app designer, Wavemarrow</p>
<div class="card-wave">{b.wave_lines('#D7F75B', 0.9, 3)}</div>
</aside>
<div>
<span class="eyebrow">About me</span>
<h2 id="about-title" style="margin-top:14px;max-width:18ch">One person, from first sketch to launch</h2>
<p class="lead" style="margin-top:20px">At Wavemarrow you talk directly to the person who designs and builds your site. No account managers, no hand-offs: I know your project from start to finish and stay your point of contact afterwards.</p>
<div class="why-list">
<div class="reveal"><h3><span class="icon-tile">{icon('eye')}</span>See first, then decide</h3><p>You get a free first design before you pay anything, so you know exactly what you are saying yes to.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('bolt')}</span>Fast and findable</h3><p>I build light and mobile first. That makes your site fast, and speed helps with Google.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('user')}</span>One point of contact</h3><p>Questions, changes or something new? Just email or call me.</p></div>
<div class="reveal"><h3><span class="icon-tile">{icon('tag')}</span>Fair, fixed prices</h3><p>The price is fixed before I start. Extra work only if you want it, and always agreed first.</p></div>
</div>
</div>
</div>
</section>

<section class="section tint" aria-labelledby="faq-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Frequently asked</span><h2 id="faq-title">Good to know</h2></div>
<p class="lead">Is your question not here? <a class="link-arrow" href="/contact/">Just ask {icon('arrow')}</a></p>
</div>
<div class="faq">{faq_block(faq)}</div>
</div>
</section>

{cta()}'''
        return page('/', 'Wavemarrow · Web design studio from Vlissingen, the Netherlands',
                    'Wavemarrow is the web design studio of Guyon van den Bos: fast, polished websites and web apps for businesses, from Vlissingen, the Netherlands, for clients anywhere. Template or custom design, with a free first design.',
                    body, ld + faq_ld(faq))

    # ------------------------------------------------------------ work
    def work():
        def project(pid, flip, media, badge, title, text, facts, links, note=''):
            f = ''.join(f'<dt>{k}</dt><dd>{v}</dd>' for k, v in facts)
            l = ''.join(f'<a class="btn {"btn-ink" if i == 0 else "btn-line"}" href="{u}" target="_blank" rel="noopener">{t} {icon("ext")}</a>' for i, (t, u) in enumerate(links))
            n = f'<p class="note">{note}</p>' if note else ''
            row = f'<div class="btn-row">{l}</div>' if l else ''
            return (f'<article class="project{" flip" if flip else ""}" id="{pid}" aria-labelledby="{pid}-t">'
                    f'<div class="project-media reveal">{media}</div>'
                    f'<div class="project-body"><span class="badge">{badge}</span><h2 id="{pid}-t">{title}</h2><p>{text}</p>'
                    f'<dl class="facts">{f}</dl>{n}{row}</div></article>')
        projects = [
            project('wavemarrow', True,
                    browser('wavemarrow', 'The wavemarrow.nl homepage', 'wavemarrow.nl') + phone('wavemarrow-m', 'A quote with online acceptance on a phone'),
                    'Website and web app', 'Wavemarrow',
                    'This website, in Dutch and English. Designed in its own style with lime green and a wave motif, and built without heavy frameworks so it loads fast. Behind the scenes a Cloudflare Worker protects the contact form against spam, sends enquiries straight into Wavemarrow HQ, and lets clients accept their quote online through a personal link.',
                    [('Role', 'Idea, design and build'), ('Status', 'Live'), ('Tech', 'Cloudflare Workers, D1, Turnstile')],
                    [], 'The quote on the phone is an example (in Dutch).'),
            project('wewok', False,
                    browser('wewok', 'Homepage of the design for We Wok', 'ezsnacks.nl/sites/wewok') + phone('wewok-m', 'The design for We Wok on a phone'),
                    'Website', 'We Wok',
                    'A website for We Wok, a Chinese takeaway and snack bar in Stellendam, the Netherlands. Built to get people calling: the top of the page shows live whether it is open right now, the full menu uses the same numbers as at the counter, and on phones a bar with call and directions buttons stays in view. No cookies or tracking, and the owner sees each week how many people viewed the site, called or asked for directions.',
                    [('Role', 'Design and build'), ('Status', 'Design proposal'), ('Tech', 'HTML, CSS, JavaScript, Cloudflare')],
                    [('View the design (in Dutch)', 'https://ezsnacks.nl/sites/wewok/')]),
            project('ezsnacks', True,
                    browser('ezsnacks', 'EZsnacks on a computer', 'ezsnacks.nl') + phone('ezsnacks-m', 'EZsnacks on a phone'),
                    'Web app', 'EZsnacks',
                    'Hungry? EZsnacks shows at a glance which snack bars in Vlissingen and Middelburg are open right now, with opening hours, distance, menu and a map. Works like an app on your phone, in Dutch and English.',
                    [('Role', 'Idea, design and build'), ('Status', 'Live, own product'), ('Tech', 'Web app, location, Cloudflare')],
                    [('Open EZsnacks', 'https://www.ezsnacks.nl/')]),
            project('hq', False,
                    browser('hq', 'Wavemarrow HQ: the daily overview', 'wavemarrow-hq', cls='browser full'),
                    'Web app with AI', 'Wavemarrow HQ',
                    'My own business dashboard. An AI co-founder helps plan every day, writes pitches, builds demo sites, creates content and keeps track of quotes, numbers and the growth plan. Enquiries from this website arrive in it directly.',
                    [('Role', 'Idea, design and build'), ('Status', 'In use, internal'), ('Tech', 'Web app, AI, shared database')],
                    [], 'The screenshot shows sample data.'),
            project('lightstrings', True,
                    browser('lightstrings', 'Lightstrings: strings of light', 'lightstrings', cls='browser full'),
                    'Interactive web app', 'Lightstrings',
                    'Strings of light hanging in the air. Play them with your mouse, your finger or your hands through the webcam. Hand tracking runs entirely in the browser: the video never leaves your computer.',
                    [('Role', 'Idea, design and build'), ('Status', 'Live'), ('Tech', 'Canvas, Web Audio, hand tracking')],
                    [('Try Lightstrings', 'https://guyonvandenbos.github.io/speeltuin/lightstrings/')]),
            project('vr', False,
                    '<div class="work-grid" style="gap:14px">' + browser('gitaar', 'Guitar in VR', 'gitaar-vr', cls='browser full') + browser('piano', 'Piano in VR', 'piano-vr', cls='browser full') + '</div>',
                    'VR · WebXR', 'Guitar and piano in VR',
                    'Musical instruments made of light in virtual reality, played with your own hands on a Meta Quest. On the guitar you hold chords on the neck and strum with your other hand; the piano has three octaves and responds to how hard you play.',
                    [('Role', 'Idea, design and build'), ('Status', 'Live, try it in the browser'), ('Tech', 'WebXR, 3D, hand tracking')],
                    [('Guitar VR', 'https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/gitaar/'), ('Piano VR', 'https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/piano/')]),
        ]
        body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Selected work</span>
<h1 id="page-title">Designed and built by me</h1>
<p class="lead">From websites for local businesses to web apps and experiments in VR. I came up with or designed and built every project below myself.</p>
</div>
</section>
{wave_div}
<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Projects">
<div class="wrap">
{''.join(projects)}
</div>
</section>
{cta('Shall I make something for you too?')}'''
        return page('/work/', 'Work · Wavemarrow',
                    'Websites, web apps and VR projects designed and built by Guyon van den Bos: Wavemarrow, We Wok, EZsnacks, Wavemarrow HQ, Lightstrings and instruments in VR.',
                    body)

    # ------------------------------------------------------------ pricing
    def pricing():
        def plan(kind, name, price, text, items, cta_label, href, featured=False, ribbon=''):
            rb = f'<span class="badge ribbon">{ribbon}</span>' if ribbon else ''
            btn = 'btn-lime' if featured else 'btn-ink'
            return (f'<article class="plan{" featured" if featured else ""} reveal">{rb}<span class="kind">{kind}</span><h3>{name}</h3>'
                    f'<p class="price{" text" if "€" not in price else ""}">{price}</p><p>{text}</p>{checks(items)}<a class="btn {btn}" href="{href}">{cta_label}</a></article>')
        template_plans = (
            plan('Template', 'Start', '€495<small>excl. VAT</small>', 'For when you want a solid online presence, quickly and affordably.',
                 ['One-page website with everything that matters', 'Template in your colours, with your logo', 'Perfect on phone, tablet and desktop', 'Contact form, directions and opening hours', 'Basic search engine setup', '1 round of feedback', 'Live within a week'],
                 'Choose Start', '/contact/?pakket=start')
            + plan('Template', 'Growth', '€995<small>excl. VAT</small>', 'For businesses that want to say more and let customers book directly.',
                   ['Up to 5 pages', 'Everything in Start', 'Connected to your booking system or WhatsApp', 'Google Business Profile set up', 'Search settings per page', '2 rounds of feedback', 'Live within two weeks'],
                   'Choose Growth', '/contact/?pakket=groei', featured=True, ribbon='Recommended'))
        custom_plans = (
            plan('Custom design', 'Bespoke', '<span class="from-word">from</span>€1,750<small>excl. VAT</small>', 'A fully custom design, made entirely for your business.',
                 ['Unique design, approved up front', 'Up to 7 pages', 'Tailored animations and details', 'Help with copy and imagery', 'Google Business Profile set up', '3 rounds of feedback', 'Schedule agreed together'],
                 'Request a proposal', '/contact/?pakket=maatwerk')
            + plan('Custom design', 'Web app or app design', 'On request', 'A booking tool, customer portal, dashboard or the design of your app.',
                   ['Free intro call and advice', 'Fixed price after a short intake', 'A clickable prototype first', 'Built in clear, manageable steps', 'Design only is possible too'],
                   'Discuss your idea', '/contact/?pakket=app'))
        extras = [
            ('Extra page', 'on top of your package', '€95'),
            ('Copywriting', 'per page', '€60'),
            ('Second language', 'for example Dutch or English', '€195'),
            ('Logo refresh', 'cleaner and sharp on every screen', '€150'),
            ('Google Business Profile', 'with Start; included in the rest', '€75'),
            ('Care and hosting', 'cancel monthly, more work tailored', 'from €29 p/m'),
        ]
        extras_html = ''.join(f'<div class="extra reveal"><b>{n}<span>{s}</span></b><span class="p">{p}</span></div>' for n, s, p in extras)

        def choice(val, name, sub, checked=False):
            return (f'<label class="choice"><input type="radio" name="basis" value="{val}"{" checked" if checked else ""}>'
                    f'<span><b>{name}</b><em>{sub}</em></span></label>')

        def addon(id_, title, sub, price, checked=False):
            pid = ' id="gbpPrice"' if id_ == 'optGbp' else ''
            return (f'<label class="addon" for="{id_}"><input type="checkbox" id="{id_}"{" checked" if checked else ""}>'
                    f'<span class="t"><b>{title}</b><em>{sub}</em></span><span class="p"{pid}>{price}</span></label>')
        compare_rows = [
            ('Design', 'Proven layout in your style', 'Completely new, just for you'),
            ('See the design first', 'Free first design', 'Free first design and design for approval'),
            ('Pages', '1 (Start) or up to 5 (Growth)', 'Up to 7, more by agreement'),
            ('Lead time', '1 to 2 weeks', '3 to 6 weeks'),
            ('Tailored animations and details', '–', '<span class="yes">Yes</span>'),
            ('Help with copy and imagery', 'As an extra', '<span class="yes">Included</span>'),
            ('Works on every phone', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>'),
            ('Findable on Google', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>'),
            ('Price', 'From €495', 'From €1,750'),
        ]
        table = ''.join(f'<tr><th scope="row">{a}</th><td>{c1}</td><td>{c2}</td></tr>' for a, c1, c2 in compare_rows)
        faq = [
            ('Are there any additional costs?', 'Only if you choose them, such as extra pages or copywriting. Care and hosting start at €29 per month and can be cancelled monthly. You register your domain yourself, or I arrange it in your name; that usually costs a few euros a year.'),
            ('How does payment work?', 'You pay 50% when you accept the quote and 50% on delivery. Prices are in euros.'),
            ('What about VAT?', 'Prices exclude VAT. Clients in the Netherlands pay 21% Dutch VAT. Business clients elsewhere in the EU with a valid VAT number usually pay no Dutch VAT (reverse charge), and clients outside the EU usually pay none either. Your quote shows exactly what applies to you.'),
            ('What if I want more than the package includes?', 'Then I tell you up front and you get a price first. I never do extra work without agreeing on it.'),
            ('Can I move from a template to a custom design later?', 'Yes. You keep your texts, images and domain. I only charge the difference for the design and any extra pages.'),
        ]
        body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Pricing</span>
<h1 id="page-title">Clear prices, agreed up front</h1>
<p class="lead">Choose a template if you want to get online quickly and affordably, or a custom design if your site needs to be entirely yours. You always see a free first design and know exactly what it costs before we start.</p>
</div>
</section>
{wave_div}

<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Packages">
<div class="wrap plans-wrap">
<div><p class="group-label">Template</p><p class="group-sub">Live fast in your colours, with your logo.</p><div class="plans">{template_plans}</div></div>
<div><p class="group-label">Custom design</p><p class="group-sub">Designed from a blank page.</p><div class="plans">{custom_plans}</div></div>
</div>
<div class="wrap"><p style="margin-top:20px;color:var(--muted);font-size:15px">All prices are in euros and exclude VAT. Payment: 50% on acceptance, 50% on delivery.</p></div>
</section>

<section class="section tint" id="extras" aria-labelledby="extras-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Extras</span><h2 id="extras-title">Exactly what you need</h2></div>
<p class="lead">Extend your package with individual extras. You only pay for what you use.</p>
</div>
<div class="extras">{extras_html}</div>
</div>
</section>

<section class="section" id="calculator" aria-labelledby="calc-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Price builder</span><h2 id="calc-title">Work it out yourself</h2></div>
<p class="lead">Put your website together and see the cost straight away. This is an estimate; after our intro call you get a fixed price.</p>
</div>
<form class="calc" id="calc" aria-label="Price calculator">
<div class="calc-form">
<fieldset><legend>1. Choose your base</legend><div class="choice-row">
{choice('start', 'Start', 'Template · 1 page · €495')}
{choice('groei', 'Growth', 'Template · 5 pages · €995', True)}
{choice('maatwerk', 'Custom design', '7 pages · from €1,750')}
</div></fieldset>
<fieldset><legend>2. Extras</legend>
<div class="addon count"><span></span><span class="t"><b>Extra pages</b><em>€95 per page</em></span><span class="stepper"><button type="button" data-step="-1" aria-label="One page fewer">&minus;</button><output id="extraPages" aria-live="polite">0</output><button type="button" data-step="1" aria-label="One page more">+</button></span></div>
{addon('optTeksten', 'Copywriting', '€60 per page', '+ €60 p/p')}
{addon('optTaal', 'Second language', 'For example Dutch or English', '+ €195')}
{addon('optLogo', 'Logo refresh', 'Cleaner and sharp on every screen', '+ €150')}
{addon('optGbp', 'Set up Google Business Profile', 'So you show up properly on Google Maps', '+ €75')}
</fieldset>
<fieldset><legend>3. After launch</legend>
{addon('optOnderhoud', 'Care and hosting', 'Hosting, updates, backups and small changes', 'from €29 p/m', True)}
</fieldset>
</div>
<aside class="summary" aria-live="polite">
<h3>Your estimate</h3>
<ul id="sumLines"><li><span>Growth (5 pages)</span><span>€995</span></li></ul>
<div class="total">
<span class="big" id="sumExcl">€995</span>
<div class="row"><span>one-off, excl. VAT</span></div>
<div class="row"><span>Dutch VAT 21% (NL clients)</span><b id="sumBtw">€208.95</b></div>
<div class="row"><span>Total incl. Dutch VAT</span><b id="sumIncl">€1,203.95</b></div>
<div class="row"><span>After that</span><b id="sumMaand">from €29 per month</b></div>
</div>
<a class="btn btn-lime" id="calcCta" href="/contact/?pakket=groei">Request this quote {icon('arrow')}</a>
<p class="fine">An estimate based on your choices. We agree the fixed price after a free intro call.</p>
</aside>
</form>
</div>
</section>

<section class="section tint" id="maintenance" aria-labelledby="maintenance-title">
<div class="wrap about">
<aside class="about-card reveal">
<span class="badge" style="align-self:flex-start">Care and hosting</span>
<p style="font-family:var(--display);font-weight:700;font-size:56px;letter-spacing:-0.04em;line-height:1;color:var(--lime)"><span style="font-size:18px;color:var(--muted-d);font-weight:500;letter-spacing:0">from </span>€29<span style="font-size:18px;color:var(--muted-d);font-weight:500;letter-spacing:0"> per month</span></p>
<p style="color:var(--muted-d)">Cancel monthly. Excluding VAT. Larger business or more changes each month? Then a fixed price that fits.</p>
<div class="card-wave">{b.wave_lines('#D7F75B', 0.9, 3)}</div>
</aside>
<div>
<span class="eyebrow">After launch</span>
<h2 id="maintenance-title" style="margin-top:14px">Never worry about your site</h2>
<p class="lead" style="margin-top:20px;margin-bottom:28px">A website is never quite finished. With care it stays fast, secure and up to date, and you always have someone to think along with you.</p>
{checks(['Fast hosting with an SSL certificate', 'Updates and security', 'Daily backups', 'Small changes of up to 30 minutes a month', 'Help by email, reply within one working day'])}
</div>
</div>
</section>

<section class="section" aria-labelledby="compare-title">
<div class="wrap">
<div class="section-head">
<div><span class="eyebrow">Compare</span><h2 id="compare-title">Template and custom design side by side</h2></div>
<p class="lead">Not sure? Just ask. I will tell you honestly what suits your business.</p>
</div>
<div class="table-wrap"><table class="compare"><thead><tr><th scope="col">Feature</th><th scope="col">Template</th><th scope="col">Custom design</th></tr></thead><tbody>{table}</tbody></table></div>
</div>
</section>

<section class="section tint" aria-labelledby="pfaq-title">
<div class="wrap">
<div class="section-head"><div><span class="eyebrow">Questions about pricing</span><h2 id="pfaq-title">Good to know</h2></div></div>
<div class="faq">{faq_block(faq)}</div>
</div>
</section>
{cta('Ready for a website that works?', 'Book a free intro call. You get a first design and a fixed price, with no obligation.')}'''
        return page('/pricing/', 'Pricing · Wavemarrow',
                    'Websites from €495 with a template, or a custom design from €1,750. See what each package includes and work out your price yourself.',
                    body, faq_ld(faq))

    # ------------------------------------------------------------ contact
    def contact():
        kinds = [('website', 'Website'), ('eigen-ontwerp', 'Custom design'), ('web-app', 'Web app'), ('app-design', 'App design'), ('onderhoud', 'Care and hosting'), ('anders', 'Something else')]
        chips = ''.join(f'<label class="chip"><input type="radio" name="soort" value="{v}"{" checked" if v == "website" else ""}><span>{l}</span></label>' for v, l in kinds)
        budgets = [('onbekend', 'Not sure yet'), ('tot-1000', 'Up to €1,000'), ('1000-2500', '€1,000 – €2,500'), ('2500-plus', 'More than €2,500')]
        opts = ''.join(f'<option value="{v}">{l}</option>' for v, l in budgets)
        body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Contact</span>
<h1 id="page-title">Tell me about your plans</h1>
<p class="lead">Leave your details and tell me briefly what you are looking for. I reply within one working day, and I am happy to make a first design for you, free and without obligation.</p>
</div>
</section>
{wave_div}
<section class="section" style="padding-top:clamp(32px,4vw,56px)" aria-label="Contact form">
<div class="wrap contact-grid">
<div>
<form class="form" id="contactForm" action="/api/aanvraag" method="post" novalidate>
<input type="hidden" name="lang" value="en">
<div class="form-row">
<div class="field"><label for="f-naam">Name</label><input class="input" id="f-naam" name="naam" autocomplete="name" required maxlength="100"></div>
<div class="field"><label for="f-email">Email address</label><input class="input" id="f-email" name="email" type="email" autocomplete="email" required maxlength="160"></div>
</div>
<div class="form-row">
<div class="field"><label for="f-tel">Phone <span class="opt">(optional)</span></label><input class="input" id="f-tel" name="telefoon" type="tel" autocomplete="tel" maxlength="40"></div>
<div class="field"><label for="f-bedrijf">Company <span class="opt">(optional)</span></label><input class="input" id="f-bedrijf" name="bedrijf" autocomplete="organization" maxlength="120"></div>
</div>
<fieldset class="field"><legend>What can I help you with?</legend><div class="chips">{chips}</div></fieldset>
<div class="field"><label for="f-budget">Budget <span class="opt">(estimate)</span></label><select class="select" id="f-budget" name="budget">{opts}</select></div>
<div class="field"><label for="f-bericht">Your message</label><textarea class="textarea" id="f-bericht" name="bericht" required maxlength="4000" placeholder="For example: I run a hair salon and want customers to book appointments online."></textarea></div>
<div class="hp" aria-hidden="true"><label for="f-website">Leave this field empty</label><input id="f-website" name="website" tabindex="-1" autocomplete="off"></div>
<label class="consent field" for="f-akkoord"><input type="checkbox" id="f-akkoord" name="akkoord" value="ja" required><span>I agree that Wavemarrow uses my details to respond to my enquiry, as described in the <a href="/privacy/">privacy policy</a>.</span></label>
<div class="turnstile-wrap"><div class="cf-turnstile" data-sitekey="{b.SITEKEY}" data-language="en" data-theme="light" data-size="flexible"></div></div>
<p class="form-status err" id="formStatus" role="alert" tabindex="-1" hidden></p>
<div><button class="btn btn-ink" id="sendBtn" type="submit">Send my enquiry {icon('arrow')}</button></div>
</form>
<div class="success" id="formDone" tabindex="-1" hidden>
<span class="tick">{icon('check')}</span>
<h2 style="font-size:clamp(28px,3vw,38px)">Thank you, <span id="doneName">your enquiry is in</span>!</h2>
<p>Your enquiry has arrived. I read every one personally and reply within one working day, at the email address you gave.</p>
<p><a class="link-arrow" href="/work/">Meanwhile, see my work {icon('arrow')}</a></p>
</div>
</div>
<aside class="side-card">
<h3>What happens next</h3>
<ol>
<li><span><b>I reply within one working day</b>With a few questions or a suggestion for a short call.</span></li>
<li><span><b>Intro call</b>By phone, video or in person. Free and without obligation.</span></li>
<li><span><b>Free first design and fixed price</b>You see what your site will look like first and know exactly what it costs.</span></li>
</ol>
<div><p style="color:var(--muted-d);font-size:15px;margin-bottom:6px">Prefer email?</p><a class="mail" href="mailto:{EMAIL}">{EMAIL}</a></div>
</aside>
</div>
</section>'''
        extra = '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>\n'
        return page('/contact/', 'Contact · Wavemarrow',
                    'Get in touch with Wavemarrow about a website, web app or app design. A reply within one working day and a free first design.',
                    body, extra)

    def thanks():
        body = f'''<section class="section" aria-labelledby="page-title">
<div class="wrap" style="max-width:820px">
<div class="success">
<span class="tick">{icon('check')}</span>
<h1 id="page-title" style="font-size:clamp(34px,4.5vw,54px)">Thank you, your enquiry is in!</h1>
<p class="lead">I read it personally and reply within one working day, at the email address you gave.</p>
<div class="btn-row"><a class="btn btn-ink" href="/work/">See my work {icon('arrow')}</a><a class="btn btn-line" href="/">Back to the homepage</a></div>
</div>
</div>
</section>'''
        return page('/contact/thanks/', 'Thank you · Wavemarrow', 'Your enquiry has been received.', body, '<meta name="robots" content="noindex">\n')

    # ------------------------------------------------------------ privacy & terms
    def privacy():
        body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Privacy</span>
<h1 id="page-title">Privacy policy</h1>
<p class="lead">How Wavemarrow handles your data. In short: I only use what I need to help you, and I only measure with your permission.</p>
</div>
</section>
<section class="section" aria-label="Privacy policy">
<div class="wrap prose">
<h2>Who I am</h2>
<p>Wavemarrow is the business of Guyon van den Bos, based in the Netherlands.{b.legal_sentence('en')} I am responsible for processing your personal data as described in this policy. You can reach me at <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
<h2>What data I process</h2>
<p>When you fill in the contact form, I receive the details you provide yourself: your name and email address, and if you fill them in, your phone number, company name, your choices and your message.</p>
<p>To prevent abuse and spam, I also store an encrypted code of your IP address with each enquiry that cannot be traced back. I do not store the IP address itself.</p>
<h2>What I use it for</h2>
<ul>
<li>To respond to your enquiry and stay in touch about your project.</li>
<li>To prepare a proposal or quote and, if you become a client, to carry out the work.</li>
</ul>
<p>I do not use your data for newsletters or advertising, and I never sell it to anyone.</p>
<h2>Legal basis</h2>
<p>I process your data based on your consent (the checkbox in the form, and for advertising cookies your choice in the cookie notice) and, if we work together, because it is necessary to prepare and perform our agreement, in line with the EU General Data Protection Regulation (GDPR).</p>
<h2>How long I keep it</h2>
<p>Enquiries that do not lead to a project are kept for at most two years after our last contact. Data needed for my administration, such as invoices, is kept for seven years, as Dutch law requires.</p>
<h2>Who else processes it</h2>
<p>This website runs on Cloudflare. Cloudflare hosts the site, protects it against attacks, checks with Turnstile whether a form was filled in by a human and stores enquiries in a database. Cloudflare processes this data only on my behalf.</p>
<h2 id="cookies">Cookies and advertising</h2>
<p>I advertise through Google Ads. Only if you click <em>Accept</em> in the cookie notice does this site load the Google tag. Google then sets cookies that let me measure whether someone came to the site through an ad and then sent an enquiry. I see no names or email addresses in this, only numbers. I do not use personalised advertising (remarketing) or visitor analytics that follow you.</p>
<p>If you click <em>Decline</em>, or make no choice, nothing is sent to Google. Your choice is stored in your own browser. You can change it any time via <button type="button" class="linklike" data-cookie-settings>Cookie settings</button>, also at the bottom of every page. Google processes this data under the <a href="https://policies.google.com/privacy?hl=en" target="_blank" rel="noopener">Google privacy policy</a>; the cookies expire after at most 90 days.</p>
<p>Turnstile's spam check uses technical data from your browser only to determine whether you are human.</p>
<h2>Your rights</h2>
<p>You can always access, correct or delete your data, and object to its use. You can also withdraw your consent. Just email <a href="mailto:{EMAIL}">{EMAIL}</a>; I reply within a month.</p>
<p>If you are not happy with how I handle your data, you can file a complaint with the Dutch Data Protection Authority, the <a href="https://autoriteitpersoonsgegevens.nl/en" target="_blank" rel="noopener">Autoriteit Persoonsgegevens</a>, or with the supervisory authority in your own country.</p>
<h2>Changes</h2>
<p>This policy may change as the site changes. The latest version is always on this page. Last updated: 2 December 2026.</p>
</div>
</section>'''
        return page('/privacy/', 'Privacy policy · Wavemarrow',
                    'How Wavemarrow handles your personal data: what data, what for, how long, and your rights.', body)

    def terms():
        art = [
            ('1. Who, what and when', [
                'These terms apply to all quotes, projects and services of Wavemarrow, the business of Guyon van den Bos ("I"), based in Vlissingen, the Netherlands.' + b.legal_sentence('en') + ' "You" are the client who gives me an assignment.',
                'Agreements that differ from these terms only apply if we have recorded them in writing or by email. The general terms of the client do not apply.',
            ]),
            ('2. Quotes and agreement', [
                'A quote is non-binding and valid until the date shown on it. If there is no date, it is valid for 30 days.',
                'The agreement is made as soon as you accept: online through the accept button on the quote page, by email or with your signature. Your name and the time of your online acceptance serve as proof.',
                'Prices are in euros and exclude VAT, unless stated otherwise.',
            ]),
            ('3. Work and schedule', [
                'I carry out the work to the best of my ability, with the care you may expect from a professional. Stated timelines are a guide, not a strict deadline.',
                "You provide what I need in time, such as texts, photos, logos and access to, for example, your domain or booking system. If that comes later, the schedule moves with it.",
                'The number of feedback rounds included is stated in the package or the quote. Extra rounds or changes outside the quote are agreed in advance, at a fixed price or my hourly rate.',
            ]),
            ('4. Delivery', [
                'After the last feedback round I put the website live. If you have not reported any errors within 14 days of delivery, the site counts as accepted.',
                'Errors I made that you report within those 14 days, I fix free of charge.',
            ]),
            ('5. Payment', [
                'You pay 50% on acceptance and 50% on delivery, unless the quote says otherwise. The payment term is 14 days after the invoice date.',
                'Care and hosting are invoiced monthly in advance. They can be cancelled monthly, effective from the next month.',
                'If you do not pay on time, I first send a reminder. If payment still does not follow, I may suspend the work and the hosting until payment is made, and charge statutory interest and collection costs.',
            ]),
            ('6. Ownership and use', [
                'After full payment you may use the website and the design without restriction for your own business, and I transfer the rights to the custom work I made specifically for you.',
                'Templates, code libraries, fonts and images from third parties fall under their own licences. Those rights remain with their makers; you receive the right to use them.',
                'I may show the project in my portfolio, unless you would rather I did not.',
            ]),
            ('7. Your content', [
                "You are responsible for the texts, photos and other materials you provide, and for having the right to use them. You indemnify me against claims from others about them.",
            ]),
            ('8. Hosting and care', [
                'With care and hosting I make sure your site stays online, secure and up to date, with daily backups and small changes of up to 30 minutes a month. Larger changes are agreed in advance.',
                'I aim for a site that is always available, but I cannot guarantee uninterrupted operation, because I depend on hosting providers such as Cloudflare.',
            ]),
            ('9. Liability', [
                'My liability is limited to the amount you paid for the project, up to a maximum of what I invoiced you in the last 12 months. I am not liable for indirect damage, such as lost revenue.',
                'This limitation does not apply in case of intent or gross negligence.',
            ]),
            ('10. Privacy', [
                'If I process personal data on your behalf, for example from visitors who fill in a form on your site, I do so only on your instructions and in line with the GDPR. How I handle your own data is described in the <a href="/privacy/">privacy policy</a>.',
            ]),
            ('11. Stopping early and cooling-off period', [
                'If you stop a project early, you pay for the work I have already done and the costs I have already incurred.',
                'If you are a consumer (not a business) and accept online, you have a 14-day cooling-off period. If you ask me to start within that period, you pay for the part already carried out if you withdraw.',
            ]),
            ('12. Law and disputes', [
                'Dutch law applies to all agreements. If we cannot resolve a dispute together, it will be submitted to the competent court in the district of Zeeland-West-Brabant, the Netherlands, unless mandatory law in your country says otherwise.',
            ]),
        ]
        blocks = ''.join(f'<h2>{t}</h2>' + ''.join(f'<p>{x}</p>' for x in ps) for t, ps in art)
        body = f'''<section class="page-hero" aria-labelledby="page-title">
<div class="wrap">
<span class="eyebrow">Agreements</span>
<h1 id="page-title">Terms and conditions</h1>
<p class="lead">Clear agreements, in plain language. These terms apply to every quote and project of Wavemarrow.</p>
</div>
</section>
<section class="section" aria-label="Terms and conditions">
<div class="wrap prose">
{blocks}
<p class="small" style="margin-top:32px">Version of 1 December 2026. This is a translation of the <a href="{b.SITE}/voorwaarden/" hreflang="nl" lang="nl">Dutch terms (algemene voorwaarden)</a>; if the two differ, the Dutch version applies. Questions? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
</div>
</section>'''
        return page('/terms/', 'Terms and conditions · Wavemarrow',
                    'The terms and conditions of Wavemarrow: quotes, acceptance, delivery, payment, ownership, care and liability.', body)

    def notfound():
        body = f'''<section class="section" aria-labelledby="page-title">
<div class="wrap notfound">
<p class="code" aria-hidden="true">4<span>0</span>4</p>
<h1 id="page-title" style="font-size:clamp(32px,4vw,48px)">This page does not exist (anymore)</h1>
<p class="lead">The link may be outdated or there may be a typo in the address. You can find everything from the homepage.</p>
<div class="btn-row"><a class="btn btn-ink" href="/">Go to the homepage {icon('arrow')}</a><a class="btn btn-line" href="/contact/">Get in touch</a></div>
</div>
</section>'''
        return page('/404', 'Page not found · Wavemarrow', 'This page does not exist.', body, '<meta name="robots" content="noindex">\n')

    def accept_template():
        # Sjabloon voor wavemarrow.com/accept/<token>; de Worker vult <!--AKKOORD--> met de Engelse offerte.
        return page('/accept/', 'Quote · Wavemarrow', 'View your quote from Wavemarrow and accept it online.', '<!--AKKOORD-->',
                    '<meta name="robots" content="noindex, nofollow">\n')

    return {
        'en/_tpl/accept.html': accept_template(),
        'en/index.html': home(),
        'en/work/index.html': work(),
        'en/pricing/index.html': pricing(),
        'en/contact/index.html': contact(),
        'en/contact/thanks/index.html': thanks(),
        'en/privacy/index.html': privacy(),
        'en/terms/index.html': terms(),
        'en/404.html': notfound(),
    }


EN_URLS = ['/', '/work/', '/pricing/', '/contact/', '/terms/', '/privacy/']
