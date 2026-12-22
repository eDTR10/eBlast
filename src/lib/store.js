// The GC list and the draft message, saved in this browser.
// Each GC: { id, name, link, at (added), on (selected), done (time opened/sent or null), sent (true when eBlast sent it) }
const KEY = 'blast:v1';
const OLD_KEY = 'lgu-gc-sender'; // the old "Multiple GC sender" saved the same shape

export function load() {
  for (const key of [KEY, OLD_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const s = JSON.parse(raw);
      const items = (s.items || []).map(([id, v]) => ({ id, ...v }));
      return { text: s.text || '', texts: { V1: '', V2: '', ...(s.texts || {}) }, split: !!s.split, date: s.date || '', items };
    } catch { /* try the next key */ }
  }
  return { text: '', texts: { V1: '', V2: '' }, split: false, date: '', items: [] };
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify({ text: state.text, texts: state.texts, split: state.split, date: state.date, items: state.items.map(({ id, ...v }) => [id, v]) })); return true; }
  catch { return false; }
}

export function reducer(state, a) {
  switch (a.type) {
    case 'text': return a.key === 'V1' || a.key === 'V2' ? { ...state, texts: { ...state.texts, [a.key]: a.text } } : { ...state, text: a.text };
    case 'split': return { ...state, split: a.split };
    case 'items': return { ...state, items: a.items };
    case 'date': return { ...state, date: a.date };
    case 'add': return { ...state, items: [...state.items, ...a.items] };
    case 'patch': return { ...state, items: state.items.map(v => (v.id === a.id ? { ...v, ...a.patch } : v)) };
    case 'patchMany': return { ...state, items: state.items.map(v => (a.patches[v.id] ? { ...v, ...a.patches[v.id] } : v)) };
    case 'remove': return { ...state, items: state.items.filter(v => v.id !== a.id) };
    case 'select': return { ...state, items: state.items.map(v => ({ ...v, on: a.ids ? (a.ids.has(v.id) ? a.on : v.on) : a.on })) };
    case 'newRound': return { ...state, items: state.items.map(v => (v.done ? { ...v, done: null, sent: null } : v)) };
    default: return state;
  }
}
