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
