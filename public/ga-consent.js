/* Google Analytics 4 se souhlasem návštěvníka (Google Consent Mode v2).
 *
 * Použití: <script src="/ga-consent.js" data-ga-id="G-XXXXXXXXXX" defer></script>
 *
 * Zásady:
 * - bez data-ga-id se neděje nic,
 * - výchozí stav souhlasu je „denied“; gtag.js se stáhne až po kliknutí na „Přijmout“,
 *   takže bez souhlasu web Googlu nic neposílá a neukládá žádné cookies,
 * - reklamní souhlas (ad_*) zůstává vždy „denied“ – lišta mluví jen o měření návštěvnosti,
 * - volba se pamatuje v localStorage; lišta jde znovu otevřít prvkem [data-cookie-settings],
 *   odkazem na #cookies nebo voláním window.openCookieSettings(),
 * - na localhostu se GA nenačítá (vývoj nešpiní data).
 */
(function () {
  'use strict';

  var script = document.currentScript;
  var GA_ID = script && script.getAttribute('data-ga-id');
  if (!GA_ID) return;
  var FLOATING = script.getAttribute('data-floating') === '1';
  var KEY = 'gaConsent.v1';
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  var lang = (document.documentElement.lang || 'cs').toLowerCase().slice(0, 2);
  var T = {
    cs: { text: 'S vaším souhlasem měříme anonymně návštěvnost webu (Google Analytics). Bez souhlasu se neukládají žádné cookies.', accept: 'Přijmout', reject: 'Odmítnout', settings: 'Cookies' },
    en: { text: 'With your consent we measure site traffic anonymously (Google Analytics). No cookies are stored without consent.', accept: 'Accept', reject: 'Decline', settings: 'Cookies' },
    de: { text: 'Mit Ihrer Zustimmung messen wir anonym die Besucherzahlen (Google Analytics). Ohne Zustimmung werden keine Cookies gespeichert.', accept: 'Akzeptieren', reject: 'Ablehnen', settings: 'Cookies' }
  }[lang] || null;
  if (!T) T = { text: 'With your consent we measure site traffic anonymously (Google Analytics). No cookies are stored without consent.', accept: 'Accept', reject: 'Decline', settings: 'Cookies' };

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  var store = {
    get: function () { try { var v = localStorage.getItem(KEY); return v === 'granted' || v === 'denied' ? v : null; } catch (e) { return null; } },
    set: function (v) { try { localStorage.setItem(KEY, v); } catch (e) { /* soukromý režim – platí jen pro tuto návštěvu */ } }
  };

  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500
  });

  var loaded = false;
  function loadGa() {
    if (loaded || isLocal) return;
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(s);
    gtag('js', new Date());
    gtag('config', GA_ID);
  }

  // Bez souhlasu je měření pro toto ID vypnuté úplně (ga-disable), takže ani po odvolání
  // souhlasu na otevřené stránce neodcházejí do Googlu žádné pingy bez cookies.
  window['ga-disable-' + GA_ID] = true;

  function apply(choice) {
    window['ga-disable-' + GA_ID] = choice !== 'granted';
    gtag('consent', 'update', { analytics_storage: choice });
    if (choice === 'granted') loadGa();
  }

  var bar = null;
  function hideBar() { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); bar = null; }

  function showBar() {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'ga-consent';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', T.settings);
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:center;max-width:760px;margin:0 auto;padding:12px 16px;border-radius:10px;background:rgba(20,22,26,.96);color:#f2f2f2;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
    var p = document.createElement('span');
    p.style.cssText = 'flex:1 1 320px';
    p.textContent = T.text;
    var actions = document.createElement('span');
    actions.style.cssText = 'display:inline-flex;gap:8px';
    function btn(label, primary, choice) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'cursor:pointer;font:inherit;padding:6px 14px;border-radius:6px;border:1px solid ' + (primary ? '#f2f2f2;background:#f2f2f2;color:#14161a' : '#888;background:transparent;color:#f2f2f2');
      b.addEventListener('click', function () { store.set(choice); hideBar(); apply(choice); });
      return b;
    }
    actions.appendChild(btn(T.reject, false, 'denied'));
    actions.appendChild(btn(T.accept, true, 'granted'));
    bar.appendChild(p);
    bar.appendChild(actions);
    document.body.appendChild(bar);
  }

  window.openCookieSettings = showBar;

  function wireSettings() {
    var SEL = '[data-cookie-settings], a[href="#cookies"]';
    // Delegace: funguje i pro odkazy, které framework vykreslí později.
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (!el) return;
      e.preventDefault();
      showBar();
    });
    if (FLOATING && !document.querySelector(SEL)) {
      var f = document.createElement('button');
      f.type = 'button';
      f.textContent = T.settings;
      f.setAttribute('aria-label', T.settings);
      f.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147482999;cursor:pointer;font:12px system-ui,sans-serif;padding:3px 8px;border-radius:5px;border:1px solid rgba(128,128,128,.5);background:rgba(20,22,26,.55);color:#ddd;opacity:.6';
      f.addEventListener('click', showBar);
      document.body.appendChild(f);
    }
    if (location.hash === '#cookies') showBar();
  }

  // Volba změněná v jiné záložce platí hned i tady.
  window.addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== KEY) return;
    var c = store.get();
    if (c) { hideBar(); apply(c); }
  });

  function start() {
    var saved = store.get();
    if (saved) apply(saved); else showBar();
    wireSettings();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
