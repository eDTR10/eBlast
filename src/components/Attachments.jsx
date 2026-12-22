import { useEffect, useMemo, useRef } from 'react';
import { fileSize } from '../lib/links.js';
import Icon from './Icon.jsx';

export const MAX_FILES = 10;
export const MAX_BYTES = 25 * 1024 * 1024;

// Photos and files sent with every GC. Kept only while the page is open.
export default function Attachments({ files, onChange, disabled, say }) {
  const input = useRef(null);
  // Picture previews, released when the list changes.
  const previews = useMemo(() => files.map(f => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null)), [files]);
  useEffect(() => () => previews.forEach(u => u && URL.revokeObjectURL(u)), [previews]);

  function pick(e) {
    const next = [...files], bad = [];
    for (const f of e.target.files) {
      if (!f.size || f.size > MAX_BYTES) bad.push(f.name + (f.size ? ' is over 25 MB' : ' is empty'));
      else if (next.length >= MAX_FILES) bad.push(f.name + ' (10 files at most)');
      else if (!next.some(g => g.name === f.name && g.size === f.size)) next.push(f);
    }
    e.target.value = '';
    onChange(next);
    if (bad.length) say('Not attached: ' + bad.join('; ') + '.');
  }

  return (
    <div className="attach">
      <input ref={input} type="file" multiple hidden onChange={pick} />
      <button type="button" className="pick" onClick={() => input.current.click()} disabled={disabled}>
        <Icon name="clip" size={18} />Attach photos or files
      </button>
      {files.length > 0 && (
        <ul className="filelist">
          {files.map((f, i) => (
            <li key={f.name + f.size}>
              {previews[i]
                ? <img src={previews[i]} alt="" />
                : <span className="ico">{(f.name.split('.').pop() || 'file').slice(0, 4)}</span>}
              <div>
                <div className="nm" title={f.name}>{f.name}</div>
                <div className="sz">{fileSize(f.size)}</div>
              </div>
              <button type="button" aria-label={'Remove ' + f.name} title="Remove" disabled={disabled} onClick={() => onChange(files.filter((_, j) => j !== i))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <p className="mute">Sent with Send to all or Send to selected: up to 10 files of 25 MB each. When sending one at a time, attach them in the GC yourself.</p>
    </div>
  );
}
