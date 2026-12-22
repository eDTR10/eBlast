import { useEffect, useState } from 'react';
import { clock, okLink } from '../lib/links.js';
import Icon from './Icon.jsx';

// What the small label under the name says.
function statusText(v, live, naming) {
  if (v.done) return (v.sent ? 'Sent ' : 'Opened ') + clock(v.done);
  if (live) {
    if (live.state === 'sending') return 'Sending…';
    if (live.state === 'waiting') return 'In line';
    if (live.state === 'failed') return 'Failed: ' + (live.error || 'Not sent.');
    if (live.state === 'skipped') return live.error || 'Not sent.';
  }
  if (!v.link) return 'No GC link yet';
  if (naming && (naming.state === 'waiting' || naming.state === 'working')) return 'Getting the name…';
  return v.on === false ? 'Not selected' : 'Not yet';
}

export default function GcRow({ v, live, naming, locked, onPatch, onRemove, onEdit, onOpen, onResend, canResend }) {
  const [draft, setDraft] = useState(v.name || '');
  const [sure, setSure] = useState(false);
  useEffect(() => setDraft(v.name || ''), [v.name]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);

  const href = !v.done && okLink(v.link);
  const gettingName = naming && (naming.state === 'waiting' || naming.state === 'working');
  const cls = v.done ? 'done'
    : live && (live.state === 'sending' || live.state === 'waiting') ? 'busy'
    : live && (live.state === 'failed' || live.state === 'skipped') ? 'fail'
    : v.on === false ? 'off' : '';
  const commit = () => { const n = draft.trim(); setDraft(n); if (n !== (v.name || '')) onPatch({ name: n }); };

  return (
    <li className={cls} data-id={v.id}>
      <input type="checkbox" checked={v.on !== false} aria-label={'Select ' + (v.name || 'this GC')} onChange={e => onPatch({ on: e.target.checked })} />
      <div className="who">
        <input
          className="lgu"
          type="text"
          value={draft}
          autoComplete="off"
          aria-label="LGU name"
          placeholder={gettingName ? 'Getting the GC name…' : 'Type the LGU name'}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        />
        <div className="sub-line">
          {v.version && <span className={'tag ' + v.version.toLowerCase()}>{v.version}</span>}
          {v.system && v.system !== v.version && <span className="tag">{v.system}</span>}
          {v.province && <span className="prov">{v.province}</span>}
          <span className="mute">{statusText(v, live, naming)}</span>
        </div>
      </div>
      <div className="row">
        <a
          className={'btn' + (v.done ? ' sent' : '')}
          href={href || undefined}
          aria-disabled={v.done ? 'true' : undefined}
          target="_blank"
          rel="noopener noreferrer"
          title="Copy the message and open this GC"
          onClick={e => onOpen(e, v)}
        >{v.done ? 'Done' : 'Open'}</a>
        {(v.done || (live && (live.state === 'failed' || live.state === 'skipped'))) && canResend && (
          <button type="button" className="icon" aria-label="Resend to this GC" title="Resend to this GC" onClick={onResend}><Icon name="refresh" /></button>
        )}
        {v.done && <button type="button" className="icon" aria-label="Undo" title="Undo" onClick={() => onPatch({ done: null, sent: null })} disabled={locked}><Icon name="undo" /></button>}
        <button type="button" className="icon" aria-label="Edit link" title="Edit link" onClick={onEdit}><Icon name="edit" /></button>
        <button
          type="button"
          className="icon del"
          data-sure={sure || undefined}
          aria-label={sure ? 'Click again to remove' : 'Remove'}
          title={sure ? 'Click again to remove' : 'Remove'}
          onClick={() => (sure ? onRemove() : setSure(true))}
        ><Icon name="trash" /></button>
      </div>
    </li>
  );
}
