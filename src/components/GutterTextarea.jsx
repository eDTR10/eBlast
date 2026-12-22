import { useLayoutEffect, useRef, useState } from 'react';

// A box for links with a line number on every line. Long links wrap, so each number is given
// the height its line takes (measured with a hidden copy of the text).
export default function GutterTextarea({ value, onChange, placeholder, describedBy }) {
  const ta = useRef(null);
  const gutter = useRef(null);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState([]);

  useLayoutEffect(() => {
    const el = ta.current;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = ta.current, cs = getComputedStyle(el);
    const box = document.createElement('div');
    Object.assign(box.style, {
      position: 'absolute', visibility: 'hidden', left: '-9999px', top: '0',
      width: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 'px',
      font: cs.font, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing,
      whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-all',
    });
    for (const line of value.split('\n')) {
      const d = document.createElement('div');
      d.textContent = line || '​';
      box.append(d);
    }
    document.body.append(box);
    setHeights([...box.children].map(d => d.offsetHeight));
    box.remove();
    if (gutter.current) gutter.current.scrollTop = el.scrollTop;
  }, [value, width]);

  return (
    <div className="numbered">
      <div ref={gutter} className="gutter" aria-hidden="true">
        {(heights.length ? heights : [22]).map((h, i) => <div key={i} style={{ height: h }}>{i + 1}</div>)}
      </div>
      <textarea
        ref={ta}
        id="gc-links"
        value={value}
        spellCheck={false}
        placeholder={placeholder}
        aria-describedby={describedBy}
        onChange={e => onChange(e.target.value)}
        onScroll={e => { if (gutter.current) gutter.current.scrollTop = e.target.scrollTop; }}
      />
    </div>
  );
}
