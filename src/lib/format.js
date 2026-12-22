// Formatting that survives being sent. Messenger has no fonts or rich-text paste, so bold, italic and
// the like use styled Unicode letters: they are plain text, look the same on every device, and what you
// see in eBlast is exactly what is sent. Placeholders such as {name} are left alone.

// [first capital, first small letter, first digit] of each style (a missing digit set stays plain).
const STYLES = {
  bold: [0x1d5d4, 0x1d5ee, 0x1d7ec], // 𝗔𝗮𝟬
  italic: [0x1d608, 0x1d622, null], // 𝘈𝘢
  boldItalic: [0x1d63c, 0x1d656, 0x1d7ec], // 𝘼𝙖
  mono: [0x1d670, 0x1d68a, 0x1d7f6], // 𝙰𝚊𝟶
};
export const STYLE_NAMES = [...Object.keys(STYLES), 'strike'];

// Placeholders and web links stay plain: a styled link would no longer be a link.
export const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"{}]+/gi;
const SKIP = /(\{[a-z]+\}|@LGU|(?:https?:\/\/|www\.)[^\s<>"{}]+)/gi;
const STRIKE = '̶';

// Plain letter for every styled letter, to switch a style off again.
const REVERSE = new Map();
for (const [A, a, d] of Object.values(STYLES)) {
  for (let i = 0; i < 26; i++) { REVERSE.set(A + i, 65 + i); REVERSE.set(a + i, 97 + i); }
  if (d) for (let i = 0; i < 10; i++) REVERSE.set(d + i, 48 + i);
}

function mapChars(text, fn) {
  return text.split(SKIP).map((part, i) => (i % 2 ? part : [...part].map(fn).join(''))).join('');
}

export function applyStyle(text, style) {
  if (style === 'strike') return mapChars(text, c => (c === '\n' || c === STRIKE || c === ' ' ? c : c + STRIKE));
  const [A, a, d] = STYLES[style];
  return mapChars(text, c => {
    const n = c.codePointAt(0);
    if (n >= 65 && n <= 90) return String.fromCodePoint(A + n - 65);
    if (n >= 97 && n <= 122) return String.fromCodePoint(a + n - 97);
    if (d && n >= 48 && n <= 57) return String.fromCodePoint(d + n - 48);
    return c;
  });
}

// Back to plain letters (also removes strikethrough).
export const plainText = text => [...text.replaceAll(STRIKE, '')].map(c => (REVERSE.has(c.codePointAt(0)) ? String.fromCodePoint(REVERSE.get(c.codePointAt(0))) : c)).join('');

// Styles the text, or switches the style off when it already has it.
export function toggleStyle(text, style) {
  const styled = applyStyle(text, style);
  return styled === text ? plainText(text) : styled;
}

// ---- Lists ----
const BULLET = /^(\s*)•\s/;
const NUMBER = /^(\s*)(\d+)\.\s/;

// Adds or removes bullets / numbers on every line of the text.
export function toggleList(text, kind) {
  const lines = text.split('\n');
  const has = kind === 'bullet' ? l => BULLET.test(l) : l => NUMBER.test(l);
  const real = lines.filter(l => l.trim());
  const off = real.length > 0 && real.every(has);
  let n = 0;
  // Only empty lines selected (for example the cursor on a new line): start the list there.
  if (!real.length) return lines.map(() => (kind === 'bullet' ? '• ' : ++n + '. ')).join('\n');
  return lines.map(l => {
    if (!l.trim()) return l;
    const bare = l.replace(BULLET, '$1').replace(NUMBER, '$1');
    if (off) return bare;
    const indent = bare.match(/^\s*/)[0];
    return indent + (kind === 'bullet' ? '• ' : ++n + '. ') + bare.slice(indent.length);
  }).join('\n');
}

// Enter at the end of a list line continues the list; Enter on an empty item ends it.
// Returns { from, to, insert } to apply to the text, or null when the line is not a list item.
export function continueList(value, caret) {
  const start = value.lastIndexOf('\n', caret - 1) + 1;
  const end = value.indexOf('\n', caret) === -1 ? value.length : value.indexOf('\n', caret);
  if (caret !== end) return null;
  const line = value.slice(start, end);
  const b = line.match(BULLET), num = line.match(NUMBER);
  const m = b || num;
  if (!m) return null;
  if (!line.slice(m[0].length).trim()) return { from: start, to: end, insert: '' };
  const marker = b ? '• ' : Number(num[2]) + 1 + '. ';
  return { from: caret, to: caret, insert: '\n' + m[1] + marker };
}
