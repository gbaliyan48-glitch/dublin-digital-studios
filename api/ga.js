// Google Analytics 4 reports for the admin panel (admins only).
// Needs Vercel env vars: GA4_PROPERTY_ID, GA_CLIENT_EMAIL, GA_PRIVATE_KEY
// (from a Google Cloud service account that has Viewer access to the GA4 property).
const crypto = require('crypto');
const SUPABASE_URL = 'https://ujulysigzxxpvsjcousk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_1lFTITR_g0amQdaE3cdBjQ_mw-L7z7y';

const b64u = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function isAdmin(token) {
  if (!token) return false;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}',
  });
  return r.ok && (await r.json()) === true;
}

async function googleToken(email, key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: email, scope: 'https://www.googleapis.com/auth/analytics.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64u(sig)}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Google sign-in failed: ' + (j.error_description || j.error || r.status));
  return j.access_token;
}

const rows = (rep) => (rep && rep.rows ? rep.rows.map((r) => ({
  d: (r.dimensionValues || []).map((x) => x.value), m: (r.metricValues || []).map((x) => Number(x.value)),
})) : []);


// Accepts the private key however it was pasted: the whole JSON key file, the quoted
// JSON value, literal "\n" sequences, or a PEM squashed onto one line.
function normaliseKey(raw) {
  let v = String(raw).trim();
  if (v.startsWith('{')) { try { v = JSON.parse(v).private_key || ''; } catch (e) { /* fall through */ } }
  v = v.replace(/^"private_key"\s*:\s*/, '').replace(/,\s*$/, '').trim();
  if (v.startsWith('"') && v.endsWith('"')) { try { v = JSON.parse(v); } catch (e) { v = v.slice(1, -1); } }
  v = v.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r/g, '');
  const m = v.match(/-----BEGIN ([A-Z ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/);
  if (!m) return v;
  const body = m[2].replace(/[^A-Za-z0-9+/=]/g, '');
  return `-----BEGIN ${m[1]}-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END ${m[1]}-----\n`;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!(await isAdmin(token))) { res.statusCode = 401; return res.end(JSON.stringify({ error: 'Not signed in as an admin' })); }

  const prop = process.env.GA4_PROPERTY_ID, email = process.env.GA_CLIENT_EMAIL;
  const key = normaliseKey(process.env.GA_PRIVATE_KEY || '');
  if (!prop || !email || !key) { res.statusCode = 200; return res.end(JSON.stringify({ configured: false })); }

  const days = Math.max(1, Math.min(365, parseInt((req.query && req.query.days) || '30', 10) || 30));
  const range = [{ startDate: `${days}daysAgo`, endDate: 'today' }];
  try {
    const at = await googleToken(email, key);
    const call = (path, body) => fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:${path}`, {
      method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'GA4 error ' + r.status); return j; });
    const R = (dims, mets, extra) => Object.assign({ dateRanges: range, dimensions: dims.map((name) => ({ name })), metrics: mets.map((name) => ({ name })) }, extra || {});
    const top = (m) => ({ orderBys: [{ metric: { metricName: m }, desc: true }], limit: 15 });
    const [a, b, rt] = await Promise.all([
      call('batchRunReports', { requests: [
        R([], ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration', 'keyEvents', 'eventCount']),
        R(['date'], ['activeUsers', 'sessions', 'screenPageViews'], { orderBys: [{ dimension: { dimensionName: 'date' } }], limit: 400 }),
        R(['sessionDefaultChannelGroup'], ['sessions'], top('sessions')),
        R(['country'], ['activeUsers'], top('activeUsers')),
        R(['pagePath'], ['screenPageViews', 'activeUsers'], top('screenPageViews')),
      ] }),
      call('batchRunReports', { requests: [
        R(['sessionSourceMedium'], ['sessions'], top('sessions')),
        R(['deviceCategory'], ['activeUsers'], top('activeUsers')),
        R(['eventName'], ['eventCount'], top('eventCount')),
        R(['city'], ['activeUsers'], top('activeUsers')),
        R(['landingPage'], ['sessions', 'engagementRate'], top('sessions')),
      ] }),
      call('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] }).catch(() => null),
    ]);
    const A = a.reports || [], B = b.reports || [];
    const t = rows(A[0])[0] || { m: [] };
    res.end(JSON.stringify({
      configured: true, days,
      totals: { users: t.m[0] || 0, newUsers: t.m[1] || 0, sessions: t.m[2] || 0, views: t.m[3] || 0, engagementRate: t.m[4] || 0, avgSession: t.m[5] || 0, keyEvents: t.m[6] || 0, events: t.m[7] || 0 },
      realtime: rt && rt.rows && rt.rows[0] ? Number(rt.rows[0].metricValues[0].value) : 0,
      daily: rows(A[1]), channels: rows(A[2]), countries: rows(A[3]), pages: rows(A[4]),
      sources: rows(B[0]), devices: rows(B[1]), events: rows(B[2]), cities: rows(B[3]), landing: rows(B[4]),
    }));
  } catch (err) {
    const raw = process.env.GA_PRIVATE_KEY || '';
    const keyCheck = /DECODER|PEM|private key|asn1/i.test(String(err.message)) ? {
      rawLength: raw.length, startsWith: raw.trim().slice(0, 12).replace(/[A-Za-z0-9+/]/g, '*'),
      hasBegin: /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(raw), hasEnd: /-----END [A-Z ]*PRIVATE KEY-----/.test(raw),
      bodyChars: (key.match(/-----BEGIN[^\n]*\n([\s\S]*?)-----END/) || ['', ''])[1].replace(/\s/g, '').length,
    } : undefined;
    res.statusCode = 200; res.end(JSON.stringify({ configured: true, error: String(err.message || err), keyCheck }));
  }
};
