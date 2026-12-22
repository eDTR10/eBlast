import { missingFor, plural } from '../lib/links.js';

// Web links show as links, like Messenger does.
function linkify(text) {
  return text.split(/((?:https?:\/\/|www\.)[^\s<>"{}]+)/gi).map((p, i) => (i % 2
    ? <a key={i} href={/^www\./i.test(p) ? 'https://' + p : p} target="_blank" rel="noreferrer noopener">{p}</a>
    : p));
}

// Step 2: exactly what one GC will receive.
export default function Preview({ gcs, gcId, onGcId, messageFor, textFor, split, files, date }) {
  const gc = gcs.find(v => v.id === gcId) || gcs.find(v => v.on !== false) || gcs[0];
  const raw = gc ? textFor(gc) : '';
  const text = gc ? messageFor(gc).trim() : '';
  const missing = gc && raw.trim() ? missingFor(raw, gc) : null;
  const lines = text ? text.split('\n').length : 0;
  return (
    <section className="card step">
      <div className="step-head">
        <span className="num">2</span>
        <h2>Preview</h2>
        <div className="as">
          <label htmlFor="preview-as">As</label>
          <select id="preview-as" value={gc?.id || ''} onChange={e => onGcId(e.target.value)} disabled={!gcs.length}>
            {!gcs.length && <option value="">No GCs</option>}
            {gcs.map(v => <option key={v.id} value={v.id}>{(v.name || 'Unnamed GC') + (v.version ? ' · ' + v.version : '')}</option>)}
          </select>
        </div>
      </div>

      <div className="chat" aria-live="polite">
        <div className="chat-title">
          <b>{gc?.name || 'Group chat'}</b>
          <span>{[gc?.province, gc?.version, gc?.system !== gc?.version && gc?.system].filter(Boolean).join(' · ') || 'Messenger'}</span>
        </div>
        {text
          ? <div className="bubble">{linkify(text)}</div>
          : <p className="mute empty-bubble">{split && gc ? `No ${gc.version || 'version'} message written yet. Nothing would be sent to this GC.` : 'Your message appears here as you write it.'}</p>}
        {files.length > 0 && <div className="bubble files">{plural(files.length, 'attachment')}: {files.map(f => f.name).join(', ')}</div>}
      </div>
      <p className="mute">{text ? `${lines} line${lines === 1 ? '' : 's'} · ${text.length} characters` : ''}</p>
      {missing && <p className="adderr" role="alert">{gc.name || 'This GC'} has no {missing}, so the message would be sent with it blank. Fill it in under Your GCs, or take {'{' + missing + '}'} out of the message.</p>}
    </section>
  );
}
