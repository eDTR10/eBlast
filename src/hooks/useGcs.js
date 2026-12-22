import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { fillMessage, newId, okLink, rowKey, squash, threadKey } from '../lib/links.js';
import { load, reducer, save } from '../lib/store.js';

// The GC list and the draft messages, with saving.
export function useGcs() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const ref = useRef(state);
  ref.current = state;

  // Save 300 ms after the last change.
  useEffect(() => {
    const t = setTimeout(() => save(state), 300);
    return () => clearTimeout(t);
  }, [state]);

  const items = useMemo(() => [...state.items].sort((a, b) => (a.at || 0) - (b.at || 0)), [state.items]);

  // list: [{ name, link, on? }]. Skips links already in the list. Returns { added: [{id, name}], skipped }.
  const add = useCallback((list, defaultOn = true) => {
    const have = new Set(ref.current.items.filter(v => v.link).map(v => threadKey(v.link)));
    const fresh = [];
    let skipped = 0, t = Date.now();
    for (const g of list) {
      const key = threadKey(g.link);
      if (have.has(key)) { skipped++; continue; }
      have.add(key);
      fresh.push({ id: newId(), name: g.name || '', link: g.link, at: t++, on: g.on ?? defaultOn, done: null });
    }
    if (fresh.length) dispatch({ type: 'add', items: fresh });
    return { added: fresh.map(({ id, name }) => ({ id, name })), skipped };
  }, []);

  // rows: [{ name, province, link, version, system }] from the Google Sheet.
  // Rows already in the list are updated (keeping their sent marks); new rows are added in sheet order.
  const syncSheet = useCallback(rows => {
    const cur = ref.current.items;
    const bySheet = new Map(cur.filter(v => v.sheetKey).map(v => [v.sheetKey, v]));
    const byThread = new Map(cur.filter(v => v.link).map(v => [threadKey(v.link), v]));
    const patches = {}, fresh = [];
    const t = Date.now();
    let updated = 0;
    rows.forEach((r, i) => {
      const key = rowKey(r), link = okLink(r.link) || '';
      const have = bySheet.get(key) || (link && byThread.get(threadKey(link)));
      const fields = { name: r.name, province: r.province, version: r.version, system: r.system, sheetKey: key };
      if (have) { patches[have.id] = { ...fields, link: link || have.link || '' }; updated++; }
      else fresh.push({ id: newId(), ...fields, link, at: t + i, on: true, done: null });
    });
    if (Object.keys(patches).length) dispatch({ type: 'patchMany', patches });
    if (fresh.length) dispatch({ type: 'add', items: fresh });
    return { added: fresh.length, updated };
  }, []);

  // Chats collected from Messenger: a chat whose name contains exactly one LGU that has no link yet
  // (province in the chat name breaks ties) is attached to that LGU. Returns { matched, rest }.
  const attachLinks = useCallback(chats => {
    const cur = ref.current.items;
    const open = cur.filter(v => !v.link && v.sheetKey);
    const have = new Set(cur.filter(v => v.link).map(v => threadKey(v.link)));
    const patches = {}, claimed = new Set(), rest = [];
    let matched = 0;
    for (const c of chats) {
      if (have.has(threadKey(c.link))) continue;
      const chat = squash(c.name);
      let cand = chat ? open.filter(v => !claimed.has(v.id) && squash(v.name).length >= 3 && chat.includes(squash(v.name))) : [];
      if (cand.length > 1) cand = cand.filter(v => v.province && chat.includes(squash(v.province)));
      if (cand.length > 1) { const ver = cand.filter(v => v.version && chat.includes(squash(v.version))); if (ver.length) cand = ver; }
      if (cand.length === 1) { patches[cand[0].id] = { link: c.link }; claimed.add(cand[0].id); matched++; }
      else rest.push(c);
    }
    if (matched) dispatch({ type: 'patchMany', patches });
    return { matched, rest };
  }, []);

  // The message text for one GC: its own version's message when versions have separate messages.
  const textFor = v => (ref.current.split ? ref.current.texts[v.version] || '' : ref.current.text);

  return {
    text: state.text,
    texts: state.texts,
    split: state.split,
    items,
    setText: (text, key = 'all') => dispatch({ type: 'text', text, key }),
    setSplit: split => dispatch({ type: 'split', split }),
    add,
    syncSheet,
    attachLinks,
    patch: (id, patch) => dispatch({ type: 'patch', id, patch }),
    patchMany: patches => dispatch({ type: 'patchMany', patches }),
    remove: id => dispatch({ type: 'remove', id }),
    select: (on, ids) => dispatch({ type: 'select', on, ids }),
    newRound: () => dispatch({ type: 'newRound' }),
    date: state.date,
    setDate: date => dispatch({ type: 'date', date }),
    textFor,
    // The message for one GC, with its placeholders filled.
    messageFor: v => fillMessage(textFor(v), { ...v, date: ref.current.date }),
  };
}
