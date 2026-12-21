// One-off import: landscapers.csv (Netlify Forms export) → Supabase landscapers table.
//
// Usage (from the repo root, Node 20.12+):
//   node scripts/import_landscapers.js --dry-run   # show what would be inserted
//   node scripts/import_landscapers.js             # insert
//
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.
// Only imports business_name, contact_name, email, phone, service_area, services.
// ip, user_agent and referrer are ignored.
// Rows whose email is already in the table are skipped, so re-running is safe.

const fs = require('fs');
const path = require('path');
const { landscaperRow, insertRows } = require('../lib/forms');

const ROOT = path.join(__dirname, '..');
const CSV_PATH = path.join(ROOT, 'landscapers.csv');
const DRY_RUN = process.argv.includes('--dry-run');
const KEEP = ['business_name', 'contact_name', 'email', 'phone', 'service_area', 'services'];

// Minimal RFC 4180 CSV parser: quoted fields, "" escapes, commas and newlines inside quotes.
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter(r => r.some(v => v.trim() !== ''));
  return body.map(r => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ''])));
}

async function existingEmails({ url, key }) {
  const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/landscapers?select=email`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`Could not read existing landscapers: ${res.status} ${await res.text()}`);
  return new Set((await res.json()).map(r => (r.email || '').toLowerCase()).filter(Boolean));
}

async function main() {
  try { process.loadEnvFile(path.join(ROOT, '.env')); }
  catch { if (!DRY_RUN) throw new Error('No .env file found in the repo root.'); }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!DRY_RUN && (!url || !key)) {
    throw new Error('Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.');
  }

  const records = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'))
    .map(r => Object.fromEntries(KEEP.map(k => [k, r[k]])))
    .map(landscaperRow);

  const seen = DRY_RUN || !url ? new Set() : await existingEmails({ url, key });
  const toInsert = records.filter(r => !r.email || !seen.has(r.email.toLowerCase()));
  const skipped = records.length - toInsert.length;

  console.log(`${records.length} rows in CSV, ${skipped} already in Supabase, ${toInsert.length} to insert.`);
  for (const r of toInsert) {
    console.log(`- ${r.business_name}: ${r.services.length} services, ` +
      (r.base_zip ? `ZIP ${r.base_zip}` : `needs review (${r.notes || 'no service area'})`));
  }

  if (DRY_RUN) { console.log('\nDry run: nothing inserted.'); return; }
  if (toInsert.length) await insertRows('landscapers', toInsert, { url, key });
  console.log(`\nInserted ${toInsert.length} landscapers.`);
}

main().catch(err => { console.error('Import failed:', err.message); process.exit(1); });
