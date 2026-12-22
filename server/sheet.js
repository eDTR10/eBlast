// Reads a Google Sheet that is shared as "anyone with the link" and returns its rows.
// Columns (by header name): LGU Name, Province, Group Chat URL, Version, Type of System.

// Minimal CSV parser: quoted fields, doubled quotes, commas and line breaks inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// The sheet id and tab (gid) from a Google Sheets link.
export function sheetTarget(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const m = u.hostname === 'docs.google.com' && u.pathname.match(/^\/spreadsheets\/d\/([\w-]+)/);
  if (!m) return null;
  const gid = u.searchParams.get('gid') || (u.hash.match(/gid=(\d+)/) || [])[1] || '0';
  return { id: m[1], gid: /^\d+$/.test(gid) ? gid : '0' };
}

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const HEAD = { name: 'lguname', province: 'province', link: 'groupchaturl', version: 'version', system: 'typeofsystem' };

export async function readSheet(url) {
  const t = sheetTarget(url);
  if (!t) throw new Error('That is not a Google Sheets link.');
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${t.id}/export?format=csv&gid=${t.gid}`, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('csv')) throw new Error('Could not read the sheet. Share it as "Anyone with the link can view".');
  const table = parseCsv(await res.text());
  const head = (table.shift() || []).map(norm);
  const col = Object.fromEntries(Object.entries(HEAD).map(([k, h]) => [k, head.indexOf(h)]));
  if (col.name < 0) throw new Error('The sheet needs a column named "LGU Name" in its first row.');
  const get = (r, k) => (col[k] >= 0 ? String(r[col[k]] || '').trim() : '');
  const rows = [];
  for (const r of table) {
    const name = get(r, 'name');
    if (!name) continue;
    const version = get(r, 'version').toUpperCase();
    rows.push({ name, province: get(r, 'province'), link: get(r, 'link'), version: /^V[12]$/.test(version) ? version : version, system: get(r, 'system') });
  }
  return rows;
}
