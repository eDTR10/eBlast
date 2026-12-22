// Link and message helpers.

// messenger.com/t/<id> is the same chat as facebook.com/messages/t/<id>, but messenger.com keeps its own login.
// Chats are always opened on facebook.com, where the saved Facebook login works.
export const openLink = href => {
  try {
    const u = new URL(href);
    const m = /(^|\.)messenger\.com$/.test(u.hostname) && u.pathname.match(/^\/t\/(\d+)\/?$/);
    return m ? 'https://www.facebook.com/messages/t/' + m[1] : href;
  } catch { return href; }
};

// Accept only Messenger and Facebook https links. Returns the clean link (opened on facebook.com), or null.
export const okLink = s => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && /(^|\.)(facebook\.com|messenger\.com|m\.me)$/.test(u.hostname) && u.pathname.length > 1 ? openLink(u.href) : null;
  } catch { return null; }
};

// The part of a link that identifies the chat, so the same GC is never listed twice.
export const threadKey = link => {
  try {
    const u = new URL(link);
    const m = u.pathname.match(/\/t\/([^/]+)/);
    return m ? m[1] : u.origin + u.pathname.replace(/\/$/, '');
  } catch { return link; }
};

// Placeholders you can write in a message. {name} (also @LGU or {LGU}) is each GC's own name.
export const PLACEHOLDERS = [
  { tag: '{name}', label: 'LGU name', sub: 'The LGU name from your sheet or list' },
  { tag: '{province}', label: 'Province', sub: 'The province from your sheet' },
  { tag: '{version}', label: 'Version', sub: 'V1 or V2' },
  { tag: '{system}', label: 'Type of system', sub: 'For example BPBC' },
  { tag: '{date}', label: 'Date', sub: 'For example December 22, 2026' },
  { tag: '{day}', label: 'Weekday', sub: 'For example Tuesday' },
  { tag: '{time}', label: 'Time', sub: 'The time it is sent, for example 3:05 PM' },
];
const NAME_TAG = /(?<![\w.])@LGU\b|\{(?:name|LGU)\}/gi;
export const hasTag = text => new RegExp(NAME_TAG.source, 'i').test(text);

// The date used for {date} and {day}: the one picked (yyyy-mm-dd), or today.
const dateOf = picked => (/^\d{4}-\d{2}-\d{2}$/.test(picked || '') ? new Date(picked + 'T12:00:00') : new Date());
export const todayInput = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

// Fills every placeholder for one GC.
export function fillMessage(text, { name = '', province = '', version = '', system = '', date = '' } = {}) {
  const d = dateOf(date);
  return text
    .replace(NAME_TAG, () => name)
    .replace(/\{province\}/gi, () => province)
    .replace(/\{version\}/gi, () => version)
    .replace(/\{system\}/gi, () => system)
    .replace(/\{date\}/gi, () => d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }))
    .replace(/\{day\}/gi, () => d.toLocaleDateString('en-US', { weekday: 'long' }))
    .replace(/\{time\}/gi, () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
}

// "name, link" per line; the name is optional. Returns the lines that are good and the ones that are not.
export function parseLines(raw) {
  const good = [], bad = [];
  for (const line of raw.split('\n').map(s => s.trim()).filter(Boolean)) {
    const m = line.match(/^(.*?)[\s,]*(https:\/\/\S+)$/);
    const link = m && okLink(m[2]);
    if (link) good.push({ name: m[1].replace(/[\s,]+$/, '').trim(), link });
    else bad.push(line);
  }
  return { good, bad };
}

export const newId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const fileSize = n => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
export const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The first placeholder in the text that this GC has no value for (so it would be sent empty), or null.
export function missingFor(text, v) {
  if (hasTag(text) && !v.name) return 'name';
  for (const f of ['province', 'version', 'system']) if (new RegExp('\\{' + f + '\\}', 'i').test(text) && !v[f]) return f;
  return null;
}

// Identifies a row of the sheet. The same LGU can appear under both V1 and V2.
export const rowKey = r => [r.name, r.province, r.version].map(s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()).join('|');
export const squash = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
