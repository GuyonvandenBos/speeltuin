/* Wavemarrow — gedrag van de site: menu, rustig inschuiven, prijscalculator en contactformulier.
   Alles werkt ook zonder JavaScript; dit script maakt het alleen prettiger. */
(function () {
  'use strict';
  var doc = document;
  var EN = (doc.documentElement.lang || '').slice(0, 2) === 'en';
  var T = EN ? {
    menuOpen: 'Open menu', menuClose: 'Close menu', page: ' page', pages: ' pages', extraPage: ' extra page', extraPages: ' extra pages',
    copy: 'Copywriting', lang2: 'Second language', logo: 'Logo refresh', gbp: 'Set up Google Business Profile', included: 'included',
    from: 'from ', perMonth: ' per month', none: 'none', kCopy: 'copywriting', kLang: 'second language', kLogo: 'logo', kCare: 'care and hosting',
    estimate: ' (estimate ', exVat: ' excl. VAT)', interest: 'I am interested in: ',
    name: 'Please enter your name.', email: 'Please enter a valid email address.', msg: 'Tell me in a few words what you need help with.',
    consent: 'Please give permission so I can reply to you.', robot: 'Please confirm you are not a robot (the box above the button).',
    sending: 'Sending…', badReply: 'Unexpected response from the server.', failed: 'Sending failed. Please try again or email guyon@wavemarrow.com.',
    offline: 'No connection. Check your internet and try again, or email guyon@wavemarrow.com.'
  } : {
    menuOpen: 'Menu openen', menuClose: 'Menu sluiten', page: ' pagina', pages: " pagina's", extraPage: ' extra pagina', extraPages: " extra pagina's",
    copy: 'Teksten schrijven', lang2: 'Tweede taal', logo: 'Logo opfrissen', gbp: 'Google Bedrijfsprofiel inrichten', included: 'inbegrepen',
    from: 'vanaf ', perMonth: ' per maand', none: 'geen', kCopy: 'teksten', kLang: 'tweede taal', kLogo: 'logo', kCare: 'onderhoud',
    estimate: ' (indicatie ', exVat: ' excl. btw)', interest: 'Ik heb interesse in: ',
    name: 'Vul je naam in.', email: 'Vul een geldig e-mailadres in.', msg: 'Vertel in een paar woorden waar je mee geholpen wilt worden.',
    consent: 'Geef toestemming zodat ik je kan antwoorden.', robot: 'Bevestig nog even dat je geen robot bent (het vakje boven de knop).',
    sending: 'Versturen…', badReply: 'Onverwacht antwoord van de server.', failed: 'Versturen is niet gelukt. Probeer het opnieuw of mail naar guyon@wavemarrow.nl.',
    offline: 'Geen verbinding. Controleer je internet en probeer het opnieuw, of mail naar guyon@wavemarrow.nl.'
  };
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var eur = function (n) {
    return new Intl.NumberFormat(EN ? 'en-IE' : 'nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  };

  /* ---------- Menu ---------- */
  var menuBtn = $('.menu-btn');
  var nav = $('#site-nav');
  if (menuBtn && nav) {
    var setMenu = function (open) {
      nav.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? T.menuClose : T.menuOpen);
    };
    menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    $$('a', nav).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); } });
    window.addEventListener('resize', function () { if (window.innerWidth > 920) setMenu(false); });
  }

  /* ---------- Jaar in de footer ---------- */
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------- Rustig inschuiven (alleen wat nog onder de vouw staat) ---------- */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    $$('.reveal').forEach(function (el) {
      if (el.getBoundingClientRect().top > window.innerHeight * 0.92) {
        el.classList.add('pending');
        io.observe(el);
      }
    });
  }

  /* ---------- Prijscalculator ---------- */
  var calc = $('#calc');
  if (calc) {
    var BASES = {
      start: { naam: 'Start', prijs: 495, paginas: 1, gbp: false },
      groei: { naam: EN ? 'Growth' : 'Groei', prijs: 995, paginas: 5, gbp: true },
      maatwerk: { naam: EN ? 'Custom design' : 'Eigen ontwerp', prijs: 1750, paginas: 7, gbp: true }
    };
    var EXTRA_PAGINA = 95, TEKST_PAGINA = 60, MEERTALIG = 195, LOGO = 150, GBP = 75, ONDERHOUD = 29;
    var extraPages = 0;
    var out = $('#extraPages');
    var minus = $('[data-step="-1"]', calc);
    var plus = $('[data-step="1"]', calc);
    var render = function () {
      var baseKey = ($('input[name="basis"]:checked', calc) || {}).value || 'groei';
      var b = BASES[baseKey];
      var paginas = b.paginas + extraPages;
      var regels = [[b.naam + ' (' + b.paginas + (b.paginas === 1 ? T.page : T.pages) + ')', b.prijs]];
      if (extraPages) regels.push([extraPages + (extraPages === 1 ? T.extraPage : T.extraPages), extraPages * EXTRA_PAGINA]);
      if ($('#optTeksten', calc).checked) regels.push([T.copy + ' (' + paginas + 'x)', paginas * TEKST_PAGINA]);
      if ($('#optTaal', calc).checked) regels.push([T.lang2, MEERTALIG]);
      if ($('#optLogo', calc).checked) regels.push([T.logo, LOGO]);
      var gbpBox = $('#optGbp', calc);
      var gbpPrice = $('#gbpPrice', calc);
      gbpBox.disabled = b.gbp;
      if (b.gbp) { gbpBox.checked = true; gbpPrice.textContent = T.included; }
      else { gbpPrice.textContent = '+ ' + eur(GBP); if (gbpBox.checked) regels.push([T.gbp, GBP]); }
      var excl = regels.reduce(function (s, r) { return s + r[1]; }, 0);
      var btw = Math.round(excl * 21) / 100;
      var onderhoud = $('#optOnderhoud', calc).checked;
      $('#sumLines').innerHTML = '';
      regels.forEach(function (r) {
        var li = doc.createElement('li');
        var a = doc.createElement('span'); a.textContent = r[0];
        var c = doc.createElement('span'); c.textContent = eur(r[1]);
        li.appendChild(a); li.appendChild(c);
        $('#sumLines').appendChild(li);
      });
      $('#sumExcl').textContent = eur(excl);
      $('#sumBtw').textContent = eur(btw);
      $('#sumIncl').textContent = eur(excl + btw);
      $('#sumMaand').textContent = onderhoud ? T.from + eur(ONDERHOUD) + T.perMonth : T.none;
      out.textContent = String(extraPages);
      minus.disabled = extraPages <= 0;
      plus.disabled = extraPages >= 20;
      var keuzes = [b.naam];
      if (extraPages) keuzes.push(extraPages + (extraPages === 1 ? T.extraPage : T.extraPages));
      [['optTeksten', T.kCopy], ['optTaal', T.kLang], ['optLogo', T.kLogo], ['optOnderhoud', T.kCare]].forEach(function (o) { if ($('#' + o[0], calc).checked) keuzes.push(o[1]); });
      $('#calcCta').href = '/contact/?pakket=' + encodeURIComponent(baseKey) + '&keuze=' + encodeURIComponent(keuzes.join(', ') + T.estimate + eur(excl) + T.exVat);
    };
    calc.addEventListener('submit', function (e) { e.preventDefault(); });
    calc.addEventListener('change', render);
    calc.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-step]');
      if (!btn) return;
      e.preventDefault();
      extraPages = Math.max(0, Math.min(20, extraPages + Number(btn.getAttribute('data-step'))));
      render();
    });
    render();
  }

  /* ---------- Contactformulier ---------- */
  var form = $('#contactForm');
  if (form) {
    var params = new URLSearchParams(window.location.search);
    var pakket = params.get('pakket');
    var keuze = params.get('keuze');
    if (pakket) {
      var soort = pakket === 'maatwerk' ? 'eigen-ontwerp' : 'website';
      var radio = form.querySelector('input[name="soort"][value="' + soort + '"]');
      if (radio) radio.checked = true;
    }
    if (keuze && !form.bericht.value) {
      form.bericht.value = T.interest + keuze.slice(0, 300) + '.\n\n';
    }

    var statusEl = $('#formStatus');
    var showErr = function (msg) { statusEl.hidden = false; statusEl.textContent = msg; statusEl.focus(); };
    var clearFieldErrors = function () {
      $$('.field.invalid', form).forEach(function (f) { f.classList.remove('invalid'); });
      $$('.err', form).forEach(function (e) { e.remove(); });
    };
    var fieldError = function (name, msg) {
      var input = form.elements[name];
      if (!input) return;
      var el = input.length && !input.tagName ? input[0] : input;
      var field = el.closest('.field');
      if (!field) return;
      field.classList.add('invalid');
      var p = doc.createElement('p');
      p.className = 'err';
      p.id = 'err-' + name;
      p.textContent = msg;
      field.appendChild(p);
      if (el.setAttribute) el.setAttribute('aria-describedby', p.id);
    };
    var validate = function () {
      var errs = {};
      var naam = form.naam.value.trim();
      var email = form.email.value.trim();
      var bericht = form.bericht.value.trim();
      if (naam.length < 2) errs.naam = T.name;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errs.email = T.email;
      if (bericht.length < 10) errs.bericht = T.msg;
      if (!form.akkoord.checked) errs.akkoord = T.consent;
      return errs;
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearFieldErrors();
      statusEl.hidden = true;
      var errs = validate();
      var keys = Object.keys(errs);
      if (keys.length) {
        keys.forEach(function (k) { fieldError(k, errs[k]); });
        var first = form.elements[keys[0]];
        (first && first.focus ? first : form).focus();
        return;
      }
      var token = form.querySelector('[name="cf-turnstile-response"]');
      if (token && !token.value) { showErr(T.robot); return; }
      var btn = $('#sendBtn');
      var label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = T.sending;
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (res) { return res.json().catch(function () { return { ok: false, error: T.badReply }; }).then(function (j) { return { status: res.status, body: j }; }); })
        .then(function (r) {
          if (r.body && r.body.ok) {
            var done = $('#formDone');
            form.hidden = true;
            done.hidden = false;
            var name = $('#doneName');
            if (name) name.textContent = form.naam.value.trim().split(/\s+/)[0];
            done.focus();
            window.scrollTo({ top: done.getBoundingClientRect().top + window.scrollY - 120, behavior: reduce ? 'auto' : 'smooth' });
            return;
          }
          var b = r.body || {};
          if (b.fields) Object.keys(b.fields).forEach(function (k) { fieldError(k, b.fields[k]); });
          showErr(b.error || T.failed);
          if (window.turnstile && typeof window.turnstile.reset === 'function') { try { window.turnstile.reset(); } catch (x) { /* niets */ } }
        })
        .catch(function () { showErr(T.offline); })
        .then(function () { btn.disabled = false; btn.innerHTML = label; });
    });
  }
})();
