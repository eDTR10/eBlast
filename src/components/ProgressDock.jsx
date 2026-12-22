import { useEffect, useRef } from 'react';
import { plural } from '../lib/links.js';

const ICON = { sent: '✓', failed: '✕', skipped: '!', sending: '', waiting: '' };

// The bar at the bottom of the screen while sending: how many are done, and who was sent to.
export default function ProgressDock({ job, nameOf, onStop, onClose }) {
  const entries = Object.entries(job.results || {});
  const list = useRef(null);
  useEffect(() => { list.current?.querySelector('.sending')?.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  if (!entries.length) return null;

  const n = entries.length;
  const sent = entries.filter(([, r]) => r.state === 'sent').length;
  const failed = entries.filter(([, r]) => r.state === 'failed' || r.state === 'skipped').length;
  const current = entries.find(([, r]) => r.state === 'sending');
  const title = job.running
    ? job.note || 'Sending to ' + (current ? nameOf(current[0]) : '…')
    : job.phase === 'login-required' ? 'Stopped: log in to Facebook first'
    : job.note === 'Stopped.' ? 'Stopped' : 'Finished';

  return (
    <aside className={'progress' + (job.running ? '' : ' finished') + (job.phase === 'login-required' ? ' needs-login' : '')} role="region" aria-label="Sending progress">
      <div className="p-head">
        <b>{title}</b>
        <span className="mute">{sent} of {n} sent{failed ? ` · ${failed} not sent` : ''}</span>
        {job.running
          ? <button type="button" className="stop-mini" onClick={onStop}>Stop</button>
          : <button type="button" className="icon close" aria-label="Close" title="Close" onClick={onClose}>×</button>}
      </div>
      <div className="p-bar" aria-hidden="true"><span style={{ width: (100 * (sent + failed)) / n + '%' }} /></div>
      <ul ref={list} aria-live="polite">
        {entries.map(([id, r]) => (
          <li key={id} className={r.state} title={r.state === 'failed' || r.state === 'skipped' ? r.error || 'Not sent.' : r.state === 'sent' ? 'Sent' : r.state === 'sending' ? 'Sending now' : 'In line'}>
            <i aria-hidden="true">{ICON[r.state]}</i>{nameOf(id)}
          </li>
        ))}
      </ul>
      <span className="sr-only">{plural(sent, 'GC')} sent</span>
    </aside>
  );
}
