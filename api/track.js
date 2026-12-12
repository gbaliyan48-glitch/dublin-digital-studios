// First-party analytics collector for dublindigitalstudios.com.
// Receives events from /assets/analytics.js, adds Vercel geo headers and a
// parsed user agent, and stores them in Supabase. No IP address is stored.
const SUPABASE_URL = 'https://ujulysigzxxpvsjcousk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_1lFTITR_g0amQdaE3cdBjQ_mw-L7z7y'; // public, insert-only via RLS

const TYPES = new Set(['pageview', 'click', 'whatsapp', 'form_submit', 'engage', 'outbound', 'phone', 'email']);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|monitor|curl|wget|python|axios/i;

const cut = (v, n) => (v == null ? null : String(v).slice(0, n));
const dec = (v) => { try { return v ? decodeURIComponent(v) : null; } catch (e) { return v || null; } };

function ua(s) {
  s = s || '';
  const device = /iPad|Tablet|Tab\b/i.test(s) ? 'tablet' : /Mobi|Android|iPhone/i.test(s) ? 'mobile' : 'desktop';
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung' :
    /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Other';
  const os = /Windows/.test(s) ? 'Windows' : /iPhone|iPad|iOS/.test(s) ? 'iOS' : /Android/.test(s) ? 'Android' :
    /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : 'Other';
  return { device, browser, os };
}

async function insert(table, rows) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(rows),
  });
  return r.ok;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  const agent = req.headers['user-agent'] || '';
  if (BOT.test(agent)) { res.statusCode = 204; return res.end(); }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body) {
    const chunks = []; for await (const c of req) chunks.push(c);
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'); } catch (e) { body = null; }
  }
  if (!body) { res.statusCode = 400; return res.end(); }

  const geo = {
    country: cut(req.headers['x-vercel-ip-country'], 8),
    region: cut(dec(req.headers['x-vercel-ip-country-region']), 80),
    city: cut(dec(req.headers['x-vercel-ip-city']), 80),
  };
  const u = ua(agent);

  try {
    if (body.lead) {
      const l = body.lead;
      await insert('leads', [{
        name: cut(l.name, 120), business: cut(l.business, 160), email: cut(l.email, 200), country: cut(l.country, 80),
        type: cut(l.type, 120), budget: cut(l.budget, 80), requirements: cut(l.requirements, 4000), page: cut(l.page, 300),
        geo_country: geo.country,
      }]);
    }
    const list = (Array.isArray(body.events) ? body.events : []).slice(0, 20).filter((e) => e && TYPES.has(e.type));
    if (list.length) {
      await insert('events', list.map((e) => ({
        type: e.type, path: cut(e.path, 300), title: cut(e.title, 200), referrer: cut(e.referrer, 300), ref_host: cut(e.ref_host, 120),
        utm_source: cut(e.utm_source, 80), utm_medium: cut(e.utm_medium, 80), utm_campaign: cut(e.utm_campaign, 120),
        country: geo.country, region: geo.region, city: geo.city, device: u.device, browser: u.browser, os: u.os,
        lang: cut(e.lang, 16), screen_w: Number.isFinite(+e.screen_w) ? Math.round(+e.screen_w) : null,
        session_id: cut(e.session_id, 40), label: cut(e.label, 120), target: cut(e.target, 300),
        value: Number.isFinite(+e.value) ? +e.value : null, scroll: Number.isFinite(+e.scroll) ? Math.round(+e.scroll) : null,
      })));
    }
    res.statusCode = 204; return res.end();
  } catch (err) {
    res.statusCode = 500; return res.end();
  }
};
