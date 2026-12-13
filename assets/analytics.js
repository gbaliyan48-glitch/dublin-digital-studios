/* Dublin Digital Studios: GA4 with Google Consent Mode v2 and a cookie banner.
   The Measurement ID lives in /assets/site-config.js (window.DDS_GA_ID). */
(function () {
  var ID = window.DDS_GA_ID || '';
  var KEY = 'dds-consent';
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  var choice = stored();
  gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    analytics_storage: choice === 'granted' ? 'granted' : 'denied',
    wait_for_update: 500
  });

  if (ID) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
    gtag('js', new Date());
    gtag('config', ID, { anonymize_ip: true });
  }

  function setConsent(v) {
    store(v);
    gtag('consent', 'update', { analytics_storage: v });
    var b = document.getElementById('dds-consent');
    if (b) b.remove();
  }

  function banner() {
    if (!ID || stored()) return;
    var d = document.createElement('div');
    d.id = 'dds-consent';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Cookie preferences');
    d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:560px;margin:0 auto;background:#1C1B1B;color:#fff;border:1px solid #313030;border-radius:16px;padding:16px 18px;font:14px/20px "Instrument Sans",system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;flex-wrap:wrap;gap:12px;align-items:center';
    d.innerHTML = '<p style="margin:0;flex:1 1 260px;color:#C8C6C5">We use analytics cookies to understand how visitors use our site and improve it. No advertising cookies. <a href="/privacy" style="color:#FFD600;text-decoration:underline">Privacy</a></p>' +
      '<div style="display:flex;gap:8px"><button type="button" data-c="denied" style="min-height:40px;padding:0 16px;border-radius:999px;border:1px solid #474646;background:transparent;color:#fff;font:600 14px inherit;cursor:pointer">Reject</button>' +
      '<button type="button" data-c="granted" style="min-height:40px;padding:0 16px;border-radius:999px;border:0;background:#FFD600;color:#111;font:600 14px inherit;cursor:pointer">Accept</button></div>';
    d.addEventListener('click', function (e) {
      var v = e.target && e.target.getAttribute && e.target.getAttribute('data-c');
      if (v) setConsent(v);
    });
    document.body.appendChild(d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();

  // Lead events: every WhatsApp click and enquiry-form submit.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/wa\.me|whatsapp/i.test(href)) {
      gtag('event', 'generate_lead', {
        method: 'whatsapp',
        link_text: (a.textContent || '').trim().slice(0, 80),
        page_path: location.pathname
      });
    }
  }, true);
  document.addEventListener('submit', function (e) {
    gtag('event', 'generate_lead', { method: 'enquiry_form', page_path: location.pathname, form_id: (e.target && e.target.id) || '' });
  }, true);
})();

/* First-party, cookieless analytics: page views, clicks, WhatsApp/phone/email
   taps, enquiry forms and engaged time, sent to /api/track (stored in the
   agency's own Supabase database). No cookies; no IP address is stored. A
   tab-level session id is kept in sessionStorage only after analytics consent. */
(function () {
  if (/^\/admin/.test(location.pathname) || navigator.webdriver) return;
  var SB = 'https://ujulysigzxxpvsjcousk.supabase.co', KEY = 'sb_publishable_1lFTITR_g0amQdaE3cdBjQ_mw-L7z7y';
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function consent() { try { return localStorage.getItem('dds-consent') === 'granted'; } catch (e) { return false; } }
  var sid = rid();
  if (consent()) { try { sid = sessionStorage.getItem('dds-sid') || sid; sessionStorage.setItem('dds-sid', sid); } catch (e) {} }
  var q = new URLSearchParams(location.search), ref = document.referrer || '', refHost = '';
  try { refHost = ref ? new URL(ref).hostname.replace(/^www\./, '') : ''; } catch (e) {}
  if (refHost === location.hostname.replace(/^www\./, '')) refHost = '';
  function base(type) {
    return { type: type, path: location.pathname, title: document.title.slice(0, 200), referrer: refHost ? ref.slice(0, 300) : '',
      ref_host: refHost, utm_source: q.get('utm_source') || '', utm_medium: q.get('utm_medium') || '', utm_campaign: q.get('utm_campaign') || '',
      lang: (navigator.language || '').slice(0, 16), screen_w: window.innerWidth, session_id: sid };
  }
  function direct(payload) {
    var h = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    if (payload.events && payload.events.length) fetch(SB + '/rest/v1/events', { method: 'POST', headers: h, body: JSON.stringify(payload.events), keepalive: true }).catch(function () {});
    if (payload.lead) fetch(SB + '/rest/v1/leads', { method: 'POST', headers: h, body: JSON.stringify([payload.lead]), keepalive: true }).catch(function () {});
  }
  function send(payload) {
    try {
      fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true })
        .then(function (r) { if (!r.ok) direct(payload); }).catch(function () { direct(payload); });
    } catch (e) { direct(payload); }
  }
  function ev(type, extra) { var e = base(type); for (var k in extra) e[k] = extra[k]; send({ events: [e] }); }

  ev('pageview', {});

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('a[href],button') : null;
    if (!el) return;
    var href = el.getAttribute('href') || '', text = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    var type = 'click';
    if (/wa\.me|whatsapp/i.test(href)) type = 'whatsapp';
    else if (/^tel:/i.test(href)) type = 'phone';
    else if (/^mailto:/i.test(href)) type = 'email';
    else if (/^https?:/i.test(href)) { try { if (new URL(href).hostname.replace(/^www\./, '') !== location.hostname.replace(/^www\./, '')) type = 'outbound'; } catch (x) {} }
    ev(type, { label: text || href.slice(0, 120), target: href.slice(0, 300) });
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e.target, lead = { page: location.pathname };
    if (f.hasAttribute && f.hasAttribute('data-dds-own')) { var o = base('form_submit'); o.label = f.id || 'enquiry form'; send({ events: [o] }); return; }
    ['name', 'business', 'email', 'country', 'type', 'budget', 'requirements'].forEach(function (k) {
      var el = f.elements && (f.elements[k] || f.querySelector('#' + k));
      if (el && el.value) lead[k] = String(el.value).slice(0, k === 'requirements' ? 4000 : 200);
    });
    var e1 = base('form_submit'); e1.label = (f.id || 'enquiry form');
    send({ events: [e1], lead: (lead.name || lead.email) ? lead : null });
  }, true);

  var t0 = Date.now(), visible = 0, last = Date.now(), maxScroll = 0, sent = false;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { visible += Date.now() - last; flush(); } else { last = Date.now(); sent = false; }
  });
  window.addEventListener('scroll', function () {
    var h = document.documentElement, p = Math.round(100 * (h.scrollTop + innerHeight) / Math.max(1, h.scrollHeight));
    if (p > maxScroll) maxScroll = Math.min(100, p);
  }, { passive: true });
  function flush() {
    if (sent) return; sent = true;
    var secs = Math.round(visible / 1000); visible = 0;
    if (secs < 1) return;
    var e = base('engage'); e.value = secs; e.scroll = maxScroll;
    var body = JSON.stringify({ events: [e] });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' })))) send({ events: [e] });
  }
  window.addEventListener('pagehide', function () { if (document.visibilityState !== 'hidden') visible += Date.now() - last; flush(); });
})();
