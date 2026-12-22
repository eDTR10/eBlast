import { useMemo, useRef, useState } from 'react';
import { continueList } from '../lib/format.js';
import { PLACEHOLDERS } from '../lib/links.js';

// Where the caret is inside the textarea, in pixels (measured with a hidden copy of the text).
function caretXY(ta, pos) {
  const d = document.createElement('div'), cs = getComputedStyle(ta);
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'lineHeight', 'letterSpacing', 'wordSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'width']) d.style[p] = cs[p];
  Object.assign(d.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', top: '0', left: '0' });
  d.textContent = ta.value.slice(0, pos);
  const s = document.createElement('span');
  s.textContent = '​';
  d.append(s);
  document.body.append(d);
  const r = { x: s.offsetLeft, y: s.offsetTop + s.offsetHeight };
  d.remove();
  return r;
}

const MENU_WIDTH = 280;

// The message box. Typing @ shows "@LGU" (each GC gets its own name there) and the names in your list.
export default function MentionTextarea({ value, onChange, names, onUndo, onRedo, onProgrammatic }) {
  const ta = useRef(null);
  const [menu, setMenu] = useState(null); // { start, end, query, x, y } while the menu is open
  const [index, setIndex] = useState(0);

  const options = useMemo(() => {
    if (!menu) return [];
    const q = menu.query.toLowerCase();
    return [...PLACEHOLDERS.map(p => ({ label: p.tag, sub: p.sub, text: p.tag })), ...names.map(n => ({ label: n, text: n }))]
      .filter(o => !q || o.label.toLowerCase().includes(q));
  }, [menu, names]);

  function refresh() {
    const el = ta.current, pos = el.selectionStart;
    // An @ at the start or after a space, followed by what you typed so far.
    const m = el.selectionStart === el.selectionEnd && el.value.slice(0, pos).match(/(^|\s)[@{]([^\s@{}]{0,30})$/);
    if (!m) return setMenu(null);
    const start = pos - m[2].length - 1;
    const c = caretXY(el, pos);
    if (!menu || menu.start !== start) setIndex(0);
    setMenu({ start, end: pos, query: m[2], x: Math.max(0, Math.min(c.x, el.offsetWidth - MENU_WIDTH)), y: c.y - el.scrollTop + 4 });
  }

  function pick(i) {
    const o = options[i];
    if (!menu || !o) return;
    const el = ta.current;
    onProgrammatic?.();
    el.setRangeText(o.text + ' ', menu.start, menu.end, 'end');
    onChange(el.value);
    setMenu(null);
    el.focus();
  }

  function onKeyDown(e) {
    // Ctrl/Cmd+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes (the message keeps its own history).
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'y') { e.preventDefault(); (k === 'y' || e.shiftKey ? onRedo : onUndo)?.(); setMenu(null); return; }
    }
    // Enter on a bullet or numbered line continues the list.
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !(menu && options.length)) {
      const el = ta.current;
      const c = el.selectionStart === el.selectionEnd && continueList(el.value, el.selectionStart);
      if (c) {
        e.preventDefault();
        onProgrammatic?.();
        el.setRangeText(c.insert, c.from, c.to, 'end');
        onChange(el.value);
        return;
      }
    }
    if (!menu || !options.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      pick(Math.min(index, options.length - 1));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setMenu(null);
    }
  }

  const open = menu && options.length > 0;
  const active = Math.min(index, Math.max(options.length - 1, 0));
  return (
    <div className="ta-wrap">
      <textarea
        ref={ta}
        id="message"
        value={value}
        placeholder="Type or paste your announcement or message here…"
        aria-autocomplete="list"
        aria-controls="mention"
        aria-activedescendant={open ? 'men-' + active : undefined}
        onChange={e => { onChange(e.target.value); refresh(); }}
        onKeyDown={onKeyDown}
        onClick={refresh}
        onBlur={() => setTimeout(() => setMenu(null), 100)}
      />
      {open && (
        <ul id="mention" role="listbox" aria-label="LGU names" style={{ left: menu.x, top: menu.y }}>
          {options.map((o, i) => (
            <li key={o.label} id={'men-' + i} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); pick(i); }}>
              <b>{o.label}</b>
              {o.sub && <small>{o.sub}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
