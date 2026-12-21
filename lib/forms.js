// Shared helpers for turning form data into Supabase rows.
// Used by netlify/functions/submission-created.js and scripts/import_landscapers.js.

const SERVICE_CODES = [
  'lawn-care', 'sod-install', 'hardscaping', 'irrigation',
  'tree-work', 'landscape-design', 'seasonal-cleanup',
];

// Labels as they appear on the site, in case a value comes through as text
const SERVICE_LABELS = {
  'lawn care & mowing': 'lawn-care',
  'lawn care': 'lawn-care',
  'sod install': 'sod-install',
  'hardscaping': 'hardscaping',
  'irrigation': 'irrigation',
  'tree work': 'tree-work',
  'landscape design': 'landscape-design',
  'seasonal cleanup': 'seasonal-cleanup',
};

function clean(v) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function toServiceCode(v) {
  const s = String(v).trim().toLowerCase();
  if (SERVICE_CODES.includes(s)) return s;
  return SERVICE_LABELS[s.replace(/&amp;/g, '&')] || null;
}

// Netlify can hand checkbox values over as an array, a JSON array string,
// a comma-separated string, or a single value. Accept all of them.
function parseServices(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  let list = raw;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (t.startsWith('[')) {
      try { list = JSON.parse(t); } catch { list = t.replace(/[[\]"]/g, '').split(','); }
    } else {
      list = t.split(',');
    }
  }
  if (!Array.isArray(list)) list = [list];
  return [...new Set(list.map(toServiceCode).filter(Boolean))];
}

function landscaperRow(data) {
  const area = clean(data.service_area);
  const isZip = area !== null && /^\d{5}$/.test(area);
  return {
    business_name: clean(data.business_name) || '(no business name)',
    contact_name: clean(data.contact_name),
    email: clean(data.email),
    phone: clean(data.phone),
    base_zip: isZip ? area : null,
    services: parseServices(data.services),
    notes: !isZip && area ? `Service area: ${area}` : null,
    needs_review: !isZip,
  };
}

function leadRow(data) {
  const service = toServiceCode(data.service || '');
  return {
    service,
    description: clean(data.description),
    yard_size: clean(data.yard_size),
    timeline: clean(data.timeline),
    budget: clean(data.budget),
    zip: clean(data.zip),
    name: clean(data.name),
    email: clean(data.email),
    phone: clean(data.phone),
  };
}

// Auth headers for Supabase's REST API. New-style keys (sb_secret_...) go in
// the apikey header only; legacy JWT keys (eyJ...) also go in Authorization.
function authHeaders(key) {
  const h = { apikey: key };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

// Insert rows through Supabase's REST API (PostgREST). No SDK needed.
async function insertRows(table, rows, { url, key }) {
  const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      ...authHeaders(key),
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase insert into ${table} failed: ${res.status} ${text}`);
  }
}

module.exports = { SERVICE_CODES, parseServices, landscaperRow, leadRow, insertRows, authHeaders };
