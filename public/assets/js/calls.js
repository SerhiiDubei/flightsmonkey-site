/* Calls from the site (ТЗ 23.10.2026).
 * - remembers the ad parameters (UTM, gclid) a visitor arrived with, 90 days;
 * - sends a phone_click event for every tel: link, with the element it came from
 *   (sticky / banner / popup / header / footer / page) and those parameters;
 * - the call pop-up on the flight results page: once per session, closes with × or Esc;
 * - "Copy" for the number on desktop;
 * - FMCalls.setPhone(): one place to swap the number if a call-tracking service is added.
 * Events go to gtag() when GA4 is loaded, otherwise to window.dataLayer for GTM. */
(function () {
  'use strict';

  var conf = {};
  try { conf = JSON.parse(document.getElementById('fm-calls-config').textContent); } catch (e) {}

  var PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid'];
  var ATTR_KEY = 'fm_attr', DAYS = 90;

  function storage(kind) { try { return window[kind]; } catch (e) { return null; } }
  function readAttr() {
    var s = storage('localStorage');
    if (!s) return {};
    try {
      var a = JSON.parse(s.getItem(ATTR_KEY) || '{}');
      return a.exp && a.exp < Date.now() ? {} : a;
    } catch (e) { return {}; }
  }
  function captureAttr() {
    var q = new URLSearchParams(location.search), touch = {}, found = false;
    PARAMS.forEach(function (p) { var v = q.get(p); if (v) { touch[p] = v.slice(0, 200); found = true; } });
    var a = readAttr();
    if (!found) return a;
    touch.landing = location.pathname;
    touch.ts = new Date().toISOString();
    if (!a.first) a.first = touch;
    a.last = touch;
    a.exp = Date.now() + DAYS * 864e5;
    var s = storage('localStorage');
    if (s) { try { s.setItem(ATTR_KEY, JSON.stringify(a)); } catch (e) {} }
    if (touch.gclid) document.cookie = 'fm_gclid=' + encodeURIComponent(touch.gclid) + ';path=/;max-age=' + DAYS * 86400 + ';SameSite=Lax';
    return a;
  }
  var attr = captureAttr();

  function track(name, params) {
    var data = { page_path: location.pathname };
    var last = attr.last || {};
    PARAMS.forEach(function (p) { if (last[p]) data[p] = last[p]; });
    for (var k in params) data[k] = params[k];
    if (typeof window.gtag === 'function') { window.gtag('event', name, data); return; }
    window.dataLayer = window.dataLayer || [];
    var push = { event: name };
    for (var j in data) push[j] = data[j];
    window.dataLayer.push(push);
  }

  function sourceOf(el) {
    var tagged = el.closest('[data-call-source]');
    if (tagged) return tagged.getAttribute('data-call-source');
    if (el.closest('header, nav, #headnav')) return 'header';
    if (el.closest('footer')) return 'footer';
    return 'page';
  }

  // Every call click on the site, in the capture phase so nothing else can swallow it
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]');
    if (!a) return;
    track('phone_click', { call_source: sourceOf(a), phone_number: a.getAttribute('href').slice(4) });
    if (conf.adsCallConversion && typeof window.gtag === 'function') {
      window.gtag('event', 'conversion', { send_to: conf.adsCallConversion });
    }
  }, true);

  // Desktop: copy the number to dial it from a phone
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-copy-phone]');
    if (!btn) return;
    var text = conf.phoneDisplay || conf.phone || '';
    var done = function () {
      var was = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = was; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
    track('phone_copy', { call_source: sourceOf(btn) });
  });

  // ---- Call pop-up ------------------------------------------------------
  var popup = conf.popup || {};
  var SEEN = 'fm_call_popup';
  var onResults = !!document.querySelector('.listcontainer');

  function popupSeen() { var s = storage('sessionStorage'); try { return !!s && s.getItem(SEEN) === '1'; } catch (e) { return false; } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  function closePopup(box, how) {
    if (!box.parentNode) return;
    box.parentNode.removeChild(box);
    track('phone_popup_closed', { how: how });
  }

  function showPopup(reason) {
    if (!popup.enabled || popupSeen() || document.querySelector('.fm-popup')) return false;
    var s = storage('sessionStorage');
    if (s) { try { s.setItem(SEEN, '1'); } catch (e) {} }

    var box = el('div', 'fm-popup');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'false');
    box.setAttribute('aria-labelledby', 'fm-popup-title');
    box.setAttribute('data-call-source', 'popup');
    var x = el('button', 'fm-popup-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    var title = el('strong', '', popup.title || 'Call now');
    title.id = 'fm-popup-title';
    var call = el('a', 'fm-popup-call');
    call.href = 'tel:' + (conf.phone || '');
    call.setAttribute('data-call-number', '');
    call.appendChild(el('i', 'fa-solid fa-phone'));
    call.appendChild(document.createTextNode(' ' + (popup.button || 'Call') + ' '));
    var num = el('span', '', conf.phoneDisplay || conf.phone || '');
    num.setAttribute('data-call-display', '');
    call.appendChild(num);
    box.appendChild(x);
    box.appendChild(title);
    if (popup.text) box.appendChild(el('p', '', popup.text));
    box.appendChild(call);
    if (conf.independentNote) box.appendChild(el('p', 'fm-popup-note', conf.independentNote));
    document.body.appendChild(box);

    x.addEventListener('click', function () { closePopup(box, 'close_button'); });
    document.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Escape') { closePopup(box, 'escape'); document.removeEventListener('keydown', onKey); }
    });
    track('phone_popup_shown', { reason: reason });
    return true;
  }

  if (onResults && popup.enabled) {
    // While the flight list is still loading — the moment competitors use
    if (popup.showWhileResultsLoad) {
      setTimeout(function () {
        var loader = document.querySelector('.shimmerround');
        if (loader && loader.offsetParent !== null) showPopup('results_loading');
      }, 1500);
    }
    if (Number(popup.showAfterSeconds) > 0) {
      setTimeout(function () { showPopup('timer'); }, Number(popup.showAfterSeconds) * 1000);
    }
    // Desktop only: the pointer leaves through the top of the window
    if (popup.exitIntent && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      document.addEventListener('mouseout', function (e) {
        if (!e.relatedTarget && e.clientY <= 0) showPopup('exit_intent');
      });
    }
  }

  // ---- Help pop-up: scrollable full page on phones, small card on desktop --
  // Every page except the flight results (they have their own call card). Once per session.
  var help = conf.helpPopup || {};
  var HELP_SEEN = 'fm_help_popup';
  function helpSeen() { var s = storage('sessionStorage'); try { return !!s && s.getItem(HELP_SEEN) === '1'; } catch (e) { return false; } }

  function closeHelp(box, how) {
    if (!box.parentNode) return;
    box.parentNode.removeChild(box);
    document.documentElement.classList.remove('fm-help-open');
    track('phone_popup_closed', { how: how, popup: 'help' });
  }

  // A tel: link with an optional icon; the number stays replaceable through FMCalls.setPhone()
  function callLink(cls, icon, label, withNumber) {
    var a = el('a', cls);
    a.href = 'tel:' + (conf.phone || '');
    a.setAttribute('data-call-number', '');
    if (icon) a.appendChild(el('i', 'fa-solid ' + icon));
    if (label) a.appendChild(el('span', 'fm-help-label', label));
    if (withNumber) {
      var num = el('span', 'fm-help-num', conf.phoneDisplay || conf.phone || '');
      num.setAttribute('data-call-display', '');
      a.appendChild(num);
    }
    return a;
  }

  // Phones: a full page built 1:1 to the client's reference (blue layout, 29.12.2026). Desktop keeps its own card.
  function icon(name) { return el('i', 'fa-solid ' + name); }

  function phoneBar(where) {
    var a = callLink('fmm-bar fmm-bar--' + where, '', '', false);
    var ico = el('span', 'fmm-bar-ico');
    ico.appendChild(icon('fa-phone-volume'));
    a.appendChild(ico);
    var txt = el('span', 'fmm-bar-txt');
    txt.appendChild(el('span', '', help.stripe || 'Call us'));
    var num = el('b', '', conf.phoneDisplay || conf.phone || '');
    num.setAttribute('data-call-display', '');
    txt.appendChild(num);
    a.appendChild(txt);
    return a;
  }

  // Tabs work here; a tap on a field or on Search closes the pop-up and continues in the real search form of the site
  function phoneSearch(box) {
    var wrap = el('div', 'fmm-search');
    wrap.appendChild(el('h3', '', help.searchTitle || 'Your Journey Starts Here'));
    var trip = 'round';
    var tabs = el('div', 'fmm-tabs');
    [['round', 'Round Trip'], ['oneway', 'One Way']].forEach(function (t) {
      var b = el('button', 'fmm-tab', t[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(t[0] === trip));
      b.addEventListener('click', function () {
        trip = t[0];
        tabs.querySelectorAll('.fmm-tab').forEach(function (n) { n.setAttribute('aria-pressed', String(n === b)); });
      });
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);

    function toSearch(target) {
      closeHelp(box, 'search');
      var form = document.getElementById('searchbox');
      if (!form) { location.href = '/'; return; }
      var radio = document.getElementById(trip);
      if (radio && !radio.checked) radio.click();
      form.scrollIntoView({ block: 'start' });
      var field = target && form.querySelector(target);
      if (field) field.click();
    }
    [['fa-plane-departure', 'Leaving from', '.origin_focus'], ['fa-plane-arrival', 'Going to', '.destination_focus']].forEach(function (f, i) {
      var b = el('button', 'fmm-field');
      b.type = 'button';
      b.appendChild(icon(f[0]));
      b.appendChild(el('span', '', f[1]));
      if (i === 0) b.appendChild(icon('fa-right-left fmm-swap'));
      b.addEventListener('click', function () { toSearch(f[2]); });
      wrap.appendChild(b);
    });
    var go = el('button', 'fmm-go');
    go.type = 'button';
    go.appendChild(icon('fa-magnifying-glass'));
    go.appendChild(document.createTextNode(' Search Flights'));
    go.addEventListener('click', function () { toSearch(''); });
    wrap.appendChild(go);
    return wrap;
  }

  // Same cards as the reference, but "Call for price" instead of invented fares and airlines
  function phoneFares() {
    var list = el('div', 'fmm-fares');
    (help.routes || []).forEach(function (r) {
      var row = el('div', 'fmm-fare');
      var logo = el('span', 'fmm-fare-logo');
      logo.appendChild(icon('fa-plane'));
      row.appendChild(logo);
      function stop(city, code) {
        var s = el('span', 'fmm-stop');
        s.appendChild(el('small', '', city));
        s.appendChild(el('b', '', code));
        return s;
      }
      row.appendChild(stop(r[0], r[1]));
      var line = el('span', 'fmm-line');
      line.appendChild(icon('fa-plane-departure'));
      row.appendChild(line);
      row.appendChild(stop(r[2], r[3]));
      var end = el('span', 'fmm-fare-end');
      end.appendChild(el('b', '', 'Call for price'));
      var book = callLink('fmm-book', '', 'Book Now', false);
      book.setAttribute('aria-label', 'Call to book ' + r[0] + ' to ' + r[2]);
      end.appendChild(book);
      row.appendChild(end);
      list.appendChild(row);
    });
    return list;
  }

  function phoneFooter() {
    var foot = el('div', 'fmm-foot');
    var quick = el('div', 'fmm-quick');
    quick.appendChild(el('p', '', 'Quick Link'));
    var links = el('nav', 'fmm-links');
    [['About Us', '/about'], ['Contact Us', '/contact'], ['Refund Policy', '/refund-cancellation'], ['Charges & Fees', '/charges-fees'], ['Privacy Policy', '/privacy'], ['Terms & Conditions', '/terms-condition']].forEach(function (l) {
      var a = el('a', '', l[0]);
      a.href = l[1];
      links.appendChild(a);
    });
    quick.appendChild(links);
    quick.appendChild(el('p', '', 'Payment Methods'));
    var pay = el('p', 'fmm-pay');
    pay.appendChild(icon('fa-credit-card'));
    pay.appendChild(document.createTextNode(' Major credit and debit cards'));
    quick.appendChild(pay);
    foot.appendChild(quick);
    if (conf.disclaimer) {
      var d = el('p', 'fmm-disclaimer');
      d.appendChild(el('b', '', 'Disclaimer : '));
      d.appendChild(document.createTextNode(conf.disclaimer));
      foot.appendChild(d);
    }
    var company = document.querySelector('.fcompany');
    if (company) foot.appendChild(el('p', 'fmm-company', company.textContent.trim()));
    return foot;
  }

  function phoneCard(box, x) {
    var card = el('div', 'fmm');
    x.className = 'fmm-x';
    card.appendChild(phoneBar('top'));
    card.appendChild(x);
    var hero = el('div', 'fmm-hero');
    if (help.image) {
      var img = el('img', 'fmm-img');
      img.src = help.image; img.alt = 'A support agent'; img.width = 150; img.height = 150;
      hero.appendChild(img);
    }
    var title = el('h2', 'fmm-title', help.title || 'Need help?');
    title.id = 'fm-help-title';
    hero.appendChild(title);
    if (help.subtitle) hero.appendChild(el('p', 'fmm-sub', help.subtitle));
    hero.appendChild(callLink('fmm-call', 'fa-phone-volume', '', true));
    hero.appendChild(el('p', 'fmm-line24', help.helpline || '24/7 Helpline'));
    var grid = el('div', 'fmm-grid');
    (help.services || []).forEach(function (name) { grid.appendChild(callLink('fmm-service', '', name, false)); });
    hero.appendChild(grid);
    card.appendChild(hero);
    card.appendChild(phoneSearch(box));
    card.appendChild(phoneFares());
    card.appendChild(phoneFooter());
    card.appendChild(phoneBar('bottom'));
    return card;
  }

  function showHelp(reason) {
    if (!help.enabled || helpSeen() || document.querySelector('.fm-help')) return false;
    var s = storage('sessionStorage');
    if (s) { try { s.setItem(HELP_SEEN, '1'); } catch (e) {} }

    var onPhone = window.matchMedia('(max-width: 767.98px)').matches;
    var box = el('div', 'fm-help' + (onPhone ? ' fm-help--phone' : ''));
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'fm-help-title');
    box.setAttribute('data-call-source', 'help_popup');
    var card = el('div', 'fm-help-card');
    var x = el('button', 'fm-help-x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    card.appendChild(x);
    var hero = el('div', 'fm-help-hero');
    if (help.image) {
      var img = el('img', 'fm-help-img');
      img.src = help.image; img.alt = 'A support agent'; img.width = 440; img.height = 440;
      hero.appendChild(img);
    }
    var title = el('h2', 'fm-help-title', help.title || 'Need help?');
    title.id = 'fm-help-title';
    hero.appendChild(title);
    if (help.subtitle) hero.appendChild(el('p', 'fm-help-sub', help.subtitle));
    hero.appendChild(callLink('fm-help-call', 'fa-phone-volume', '', true));
    hero.appendChild(el('p', 'fm-help-line', help.helpline || '24/7 Helpline'));
    var grid = el('div', 'fm-help-grid');
    (help.services || []).forEach(function (name) {
      grid.appendChild(callLink('fm-help-service', '', name, false));
    });
    hero.appendChild(grid);
    card.appendChild(hero);
    box.appendChild(onPhone ? phoneCard(box, x) : card);
    document.body.appendChild(box);
    document.documentElement.classList.add('fm-help-open');

    x.addEventListener('click', function () { closeHelp(box, 'close_button'); });
    box.addEventListener('click', function (e) { if (e.target === box) closeHelp(box, 'backdrop'); });
    document.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Escape') { closeHelp(box, 'escape'); document.removeEventListener('keydown', onKey); }
    });
    track('phone_popup_shown', { reason: reason, popup: 'help' });
    return true;
  }

  if (help.enabled && !onResults && !/^\/(book|thank|payment|confirm)/i.test(location.pathname)) {
    setTimeout(function () { showHelp('timer'); }, (Number(help.showAfterSeconds) || 8) * 1000);
  }

  // ---- One place to change the number (for a call-tracking service) ------
  function setPhone(e164, display) {
    var old = conf.phone;
    conf.phone = e164;
    conf.phoneDisplay = display || e164;
    document.querySelectorAll('[data-call-number]').forEach(function (n) { n.setAttribute('href', 'tel:' + e164); });
    if (old) document.querySelectorAll('a[href="tel:' + old + '"]').forEach(function (n) { n.setAttribute('href', 'tel:' + e164); });
    document.querySelectorAll('[data-call-display]').forEach(function (n) { n.textContent = conf.phoneDisplay; });
  }

  window.FMCalls = { setPhone: setPhone, showPopup: showPopup, showHelp: showHelp, track: track, attribution: function () { return readAttr(); } };
})();

