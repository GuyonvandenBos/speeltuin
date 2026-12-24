/* Wavemarrow — cookiekeuze en Google Ads-conversiemeting.
   De Google-tag laadt pas nadat de bezoeker op "Accepteren" klikt (basis-toestemmingsmodus).
   Zonder keuze of na "Weigeren" gaat er niets naar Google. */
(function () {
  'use strict';
  var AW_ID = 'AW-18607322468';
  var AW_LABEL = ''; // conversielabel "Aanvraag website" (send_to = AW_ID + '/' + AW_LABEL)
  var KEY = 'wm_consent';
  var en = document.documentElement.lang === 'en';
  var path = location.pathname;

  // Geen tag en geen banner op persoonlijke offertepagina's: de link bevat een geheime code.
  if (/^\/(akkoord|accept)\//.test(path)) return;

  var T = en ? {
    title: 'Cookies',
    text: 'May I use Google Ads cookies to measure whether my ads lead to enquiries? No other tracking. You can change this any time.',
    more: 'Privacy policy', accept: 'Accept', reject: 'Decline'
  } : {
    title: 'Cookies',
    text: 'Mag ik cookies van Google Ads gebruiken om te meten of mijn advertenties tot aanvragen leiden? Verder volg ik je niet. Je kunt dit altijd wijzigen.',
    more: 'Privacyverklaring', accept: 'Accepteren', reject: 'Weigeren'
  };

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  var loaded = false;
  function loadTag() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied', analytics_storage: 'denied' });
    gtag('js', new Date());
    gtag('config', AW_ID);
    if (AW_LABEL && /^\/contact\/(bedankt|thanks)\/$/.test(path)) {
      gtag('event', 'conversion', { send_to: AW_ID + '/' + AW_LABEL });
    }
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + AW_ID;
    document.head.appendChild(s);
  }

  function clearGoogleCookies() {
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^(_gcl|_ga|_gid|FPAU|FPGCL)/.test(n)) {
        var host = location.hostname;
        document.cookie = n + '=; Max-Age=0; path=/';
        document.cookie = n + '=; Max-Age=0; path=/; domain=' + host;
        document.cookie = n + '=; Max-Age=0; path=/; domain=.' + host.replace(/^www\./, '');
      }
    });
  }

  var banner;
  function hide() { if (banner) { banner.remove(); banner = null; } }
  function choose(v) {
    var before = get();
    set(v);
    hide();
    if (v === 'granted') loadTag();
    else {
      clearGoogleCookies();
      if (before === 'granted') location.reload(); // tag is al geladen: herladen stopt hem
    }
  }

  function show() {
    if (banner) return;
    banner = document.createElement('div');
    banner.className = 'cookiebar';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', T.title);
    banner.innerHTML =
      '<p><strong>' + T.title + '.</strong> ' + T.text + ' <a href="/privacy/#cookies">' + T.more + '</a></p>' +
      '<div class="cookiebar-btns">' +
      '<button type="button" class="btn btn-line" data-c="denied">' + T.reject + '</button>' +
      '<button type="button" class="btn btn-ink" data-c="granted">' + T.accept + '</button>' +
      '</div>';
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]');
      if (b) choose(b.getAttribute('data-c'));
    });
    document.body.appendChild(banner);
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cookie-settings]')) { e.preventDefault(); show(); }
  });

  var c = get();
  if (c === 'granted') loadTag();
  else if (c !== 'denied') show();
})();
