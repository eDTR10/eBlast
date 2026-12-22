import { useCallback, useEffect, useRef, useState } from 'react';

// Undo / redo for the message box. The browser's own undo breaks when the text is changed by a button
// (bold, lists, placeholders), so the message keeps its own history, one per message (V1, V2 or the single one).
// Typing in a quick run counts as one step; every button click is its own step.
const GAP = 700, LIMIT = 200;

export default function useHistory(text, onText, key) {
  const store = useRef({});
  const [, bump] = useState(0);
  const h = (store.current[key] ||= { past: [], future: [], cur: undefined, t: 0, skip: false, force: false });

  useEffect(() => {
    if (h.cur === undefined) { h.cur = text; return; }
    if (text === h.cur) return;
    if (h.skip) { h.skip = false; h.cur = text; bump(n => n + 1); return; }
    const now = Date.now();
    if (h.force || !h.past.length || now - h.t > GAP) { h.past.push(h.cur); if (h.past.length > LIMIT) h.past.shift(); }
    h.t = h.force ? 0 : now;
    h.force = false;
    h.future = [];
    h.cur = text;
    bump(n => n + 1);
  }, [text, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback(from => {
    const to = from === 'past' ? 'future' : 'past';
    while (h[from].length && h[from][h[from].length - 1] === h.cur) h[from].pop();
    if (!h[from].length) return false;
    const value = h[from].pop();
    h[to].push(h.cur);
    h.skip = true;
    onText(value);
    return true;
  }, [h, onText]);

  return {
    canUndo: h.past.some(v => v !== h.cur),
    canRedo: h.future.some(v => v !== h.cur),
    undo: () => go('past'),
    redo: () => go('future'),
    // Call right before a button changes the text, so that change is a step of its own.
    mark: () => { h.force = true; },
  };
}
