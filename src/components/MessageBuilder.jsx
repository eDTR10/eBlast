import { plainText, toggleList, toggleStyle } from '../lib/format.js';
import { PLACEHOLDERS, todayInput } from '../lib/links.js';
import Attachments from './Attachments.jsx';
import useHistory from '../hooks/useHistory.js';
import MentionTextarea from './MentionTextarea.jsx';

const FORMATS = [
  { kind: 'bold', label: '𝗕', title: 'Bold' },
  { kind: 'italic', label: '𝘐', title: 'Italic' },
  { kind: 'boldItalic', label: '𝘽𝙄', title: 'Bold italic' },
  { kind: 'mono', label: '𝙼', title: 'Monospace' },
  { kind: 'strike', label: 'S̶', title: 'Strikethrough' },
  { kind: 'bullet', label: '• List', title: 'Bullet list' },
  { kind: 'number', label: '1. List', title: 'Numbered list' },
  { kind: 'plain', label: 'Clear', title: 'Clear formatting (selection, or everything)' },
];

// Step 1: write the message. Placeholders, formatting, one message or one per version, attachments.
export default function MessageBuilder({
  text, onText, names, files, onFiles, sending, say, automation,
  date, onDate, split, onSplit, tab, onTab, tabLocked, audience, versionCounts, texts,
}) {
  const history = useHistory(text, onText, split ? tab : 'all');

  // Formats the selected text (or, for lists, the lines it touches).
  function format(kind) {
    const el = document.getElementById('message');
    if (!el) return;
    let { selectionStart: s, selectionEnd: e, value } = el;
    if (!(kind !== 'bullet' && kind !== 'number' && kind !== 'plain' && s === e)) history.mark();
    if (kind === 'bullet' || kind === 'number') {
      s = value.lastIndexOf('\n', s - 1) + 1; // whole lines
      const nl = value.indexOf('\n', e);
      e = nl === -1 ? value.length : nl;
      el.setRangeText(toggleList(value.slice(s, e), kind), s, e, 'end');
    } else if (kind === 'plain') {
      if (s === e) { s = 0; e = value.length; }
      el.setRangeText(plainText(value.slice(s, e)), s, e, 'select');
    } else {
      if (s === e) return say('Select some text first, then click a style.');
      el.setRangeText(toggleStyle(value.slice(s, e), kind), s, e, 'select');
    }
    onText(el.value);
    el.focus();
  }

  // Puts a placeholder where the cursor is in the message box.
  function insert(tag) {
    const el = document.getElementById('message');
    history.mark();
    if (!el) return onText(text + tag);
    el.setRangeText(tag, el.selectionStart ?? text.length, el.selectionEnd ?? text.length, 'end');
    onText(el.value);
    el.focus();
  }

  return (
    <section className="card step">
      <div className="step-head">
        <span className="num">1</span>
        <h2><label htmlFor="message">{split ? `Message for ${tab}` : 'Message construction'}</label></h2>
        <label className="check head-check"><input type="checkbox" checked={split} onChange={e => onSplit(e.target.checked)} />Different message for V1 and V2</label>
      </div>

      {split && (
        <div className="tabs" role="tablist" aria-label="Which message to edit">
          {['V1', 'V2'].map(v => (
            <button key={v} type="button" role="tab" aria-selected={tab === v} className={tab === v ? 'on' : ''} disabled={tabLocked && tab !== v} onClick={() => onTab(v)}>
              {v} message<small>{texts[v].trim() ? `${versionCounts[v]} GCs` : 'empty'}</small>
            </button>
          ))}
        </div>
      )}
      {split && tabLocked && <p className="mute">The list is filtered to {audience}. Set Version to All in Your GCs to edit the other message.</p>}

      <div className="fmt" role="toolbar" aria-label="Format the message">
        {FORMATS.map(f => (
          <button key={f.kind} type="button" className="fmt-btn" title={f.title} aria-label={f.title} onMouseDown={e => e.preventDefault()} onClick={() => format(f.kind)}>{f.label}</button>
        ))}
        <span className="fmt-sep" aria-hidden="true" />
        <button type="button" className="fmt-btn" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!history.canUndo} onMouseDown={e => e.preventDefault()} onClick={() => { history.undo(); document.getElementById('message')?.focus(); }}>↶ Undo</button>
        <button type="button" className="fmt-btn" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!history.canRedo} onMouseDown={e => e.preventDefault()} onClick={() => { history.redo(); document.getElementById('message')?.focus(); }}>↷ Redo</button>
      </div>
      <MentionTextarea value={text} onChange={onText} names={names} onUndo={history.undo} onRedo={history.redo} onProgrammatic={history.mark} />

      <div className="chips" role="group" aria-label="Insert a placeholder">
        <span className="mute">Insert:</span>
        {PLACEHOLDERS.map(p => (
          <button key={p.tag} type="button" className="chip-btn" title={p.sub} onClick={() => insert(p.tag)}>{p.tag}</button>
        ))}
        <label className="datepick" title="The date used for {date} and {day}">
          Date <input type="date" value={date || todayInput()} onChange={e => onDate(e.target.value)} />
        </label>
      </div>
      <p className="mute hint">Placeholders are filled for each GC when it is sent. Type <kbd>@</kbd> or <kbd>{'{'}</kbd> to pick one. Bold and italic use special letters that look the same everywhere; bullets and line breaks are sent exactly as shown in the preview.</p>

      {automation && <Attachments files={files} onChange={onFiles} disabled={sending} say={say} />}
    </section>
  );
}
