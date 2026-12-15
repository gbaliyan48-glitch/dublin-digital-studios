// Enquiry form endpoint (used by /healthcare-growth and /astrology-growth).
// Validates the submission, drops obvious spam (honeypot + minimum fill time),
// and saves the lead to Supabase. Returns an error status if saving fails, so
// the page never shows a false success message.
const SUPABASE_URL = 'https://ujulysigzxxpvsjcousk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_1lFTITR_g0amQdaE3cdBjQ_mw-L7z7y'; // public key; table is insert-only for the public via RLS

const S = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;
const FORMS = {
  'healthcare-growth': {
    type: 'Healthcare digital growth', country: 'India', businessLabel: 'clinic or hospital name', profLabel: 'speciality',
    budgets: ['₹25,000', '₹35,000', '₹50,000', 'Custom Requirement'],
    services: ['Website Development', 'Reels & Video Editing', 'YouTube Channel Development', 'Digital Infrastructure', 'Local SEO', 'Digital Strategy', 'Complete Digital Solution'],
  },
  'astrology-growth': {
    type: 'Astrology & spiritual business growth', country: '', businessLabel: 'business or brand name', profLabel: 'profession',
    budgets: ['Under ₹10,000', '₹10,000–₹15,000', '₹15,000–₹25,000', '₹25,000–₹35,000', '₹35,000–₹50,000', '₹50,000+'],
    services: ['Website Development', 'Reels & Video Editing', 'Social Media Management', 'YouTube Growth', 'Digital Advertising Consultancy', 'SEO', 'Consultation Booking System', 'Payment Integration', 'CRM and Automation', 'Complete Digital Solution'],
    professions: ['Astrologer', 'Numerologist', 'Vastu Consultant', 'Tarot Reader', 'Spiritual Coach', 'Astrology Academy', 'Other'],
  },
};

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return null; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return null; }
}
const reply = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };

module.exports = async (req, res) => {
  if (req.method !== 'POST') return reply(res, 405, { ok: false, error: 'Method not allowed' });
  const b = await readBody(req);
  if (!b) return reply(res, 400, { ok: false, error: 'Invalid request' });

  // Spam checks: hidden field must be empty and the form must take at least 3 seconds.
  if (S(b.company_website, 200)) return reply(res, 200, { ok: true });
  const elapsed = Number(b.elapsed_ms);
  if (!Number.isFinite(elapsed) || elapsed < 3000) return reply(res, 400, { ok: false, error: 'Please take a moment to review the form and submit again.' });

  const form = FORMS[b.form] ? b.form : 'healthcare-growth', F = FORMS[form];
  const lead = {
    name: S(b.name, 120), business: S(b.clinic, 160), phone: S(b.phone, 40), email: S(b.email, 200).toLowerCase(),
    city: S(b.city, 120), speciality: S(b.speciality, 120), website: S(b.website, 300),
    services: (Array.isArray(b.services) ? b.services : []).filter((s) => F.services.includes(s)).join(', ').slice(0, 400),
    budget: F.budgets.includes(b.budget) ? b.budget : '', requirements: S(b.message, 4000),
    consent: b.consent === true, page: S(b.page, 300) || '/' + form, source: form,
    type: F.type, country: F.country || S(b.city, 80), geo_country: (req.headers['x-vercel-ip-country'] || '').slice(0, 8) || null,
  };
  const errors = {};
  if (lead.name.length < 2) errors.name = 'Please enter your full name.';
  if (lead.business.length < 2) errors.clinic = 'Please enter your ' + F.businessLabel + '.';
  if (!PHONE.test(lead.phone) || lead.phone.replace(/\D/g, '').length < 7) errors.phone = 'Please enter a valid phone number with country code.';
  if (!EMAIL.test(lead.email)) errors.email = 'Please enter a valid email address.';
  if (lead.city.length < 2) errors.city = form === 'astrology-growth' ? 'Please enter your city and country.' : 'Please enter your city.';
  if (!lead.speciality || (F.professions && !F.professions.includes(lead.speciality))) errors.speciality = 'Please choose your ' + F.profLabel + '.';
  if (lead.website && !/^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(lead.website)) errors.website = 'Please enter a valid website address, or leave it blank.';
  if (!lead.services) errors.services = 'Please choose at least one service.';
  if (!lead.budget) errors.budget = 'Please choose an estimated monthly budget.';
  if (!lead.consent) errors.consent = 'Please agree to be contacted so we can reply.';
  if (Object.keys(errors).length) return reply(res, 422, { ok: false, error: 'Please check the highlighted fields.', fields: errors });

  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/leads`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify([lead]),
    });
    if (!r.ok) return reply(res, 502, { ok: false, error: 'We could not save your enquiry right now. Please try again or message us on WhatsApp.' });
    return reply(res, 200, { ok: true });
  } catch (e) {
    return reply(res, 502, { ok: false, error: 'We could not save your enquiry right now. Please try again or message us on WhatsApp.' });
  }
};
