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

  // ---- Help pop-up: full screen on phones, centred card on desktop -------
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

  function showHelp(reason) {
    if (!help.enabled || helpSeen() || document.querySelector('.fm-help')) return false;
    var s = storage('sessionStorage');
    if (s) { try { s.setItem(HELP_SEEN, '1'); } catch (e) {} }

    var box = el('div', 'fm-help');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'fm-help-title');
    box.setAttribute('data-call-source', 'help_popup');
    var card = el('div', 'fm-help-card');
    var x = el('button', 'fm-help-x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    var head = el('div', 'fm-help-head');
    head.appendChild(el('span', 'fm-help-badge', help.badge || ''));
    head.appendChild(x);
    card.appendChild(head);
    if (help.image) {
      var img = el('img', 'fm-help-img');
      img.src = help.image; img.alt = 'A support agent'; img.width = 640; img.height = 360;
      card.appendChild(img);
    }
    var title = el('h2', 'fm-help-title', help.title || 'Need help?');
    title.id = 'fm-help-title';
    card.appendChild(title);
    if (help.subtitle) card.appendChild(el('p', 'fm-help-sub', help.subtitle));
    if (help.text) card.appendChild(el('p', 'fm-help-text', help.text));
    var call = el('a', 'fm-help-call');
    call.href = 'tel:' + (conf.phone || '');
    call.setAttribute('data-call-number', '');
    var lab = el('span', 'fm-help-call-label');
    lab.appendChild(el('i', 'fa-solid fa-phone'));
    lab.appendChild(document.createTextNode(' ' + (help.button || 'Call')));
    call.appendChild(lab);
    var num = el('span', 'fm-help-call-num', conf.phoneDisplay || conf.phone || '');
    num.setAttribute('data-call-display', '');
    call.appendChild(num);
    if (help.buttonNote) call.appendChild(el('span', 'fm-help-call-note', help.buttonNote));
    card.appendChild(call);
    if (help.footer) card.appendChild(el('p', 'fm-help-foot', help.footer));
    if (conf.independentNote) card.appendChild(el('p', 'fm-help-foot fm-help-note', conf.independentNote));
    box.appendChild(card);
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

