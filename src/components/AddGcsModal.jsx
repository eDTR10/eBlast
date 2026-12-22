import { useEffect, useRef, useState } from 'react';
import { okLink, parseLines, plural, threadKey } from '../lib/links.js';
import { Modal } from './Dialogs.jsx';
import GutterTextarea from './GutterTextarea.jsx';
import Icon from './Icon.jsx';

const PLACEHOLDER = 'LGU Sample, https://www.facebook.com/messages/t/1234567890\nhttps://www.facebook.com/messages/t/9876543210';
const TABS = [
  { id: 'sheet', label: 'Google Sheet', icon: 'sheet' },
  { id: 'collect', label: 'From Messenger', icon: 'chat' },
  { id: 'paste', label: 'Paste links', icon: 'link' },
  { id: 'move', label: 'Move list', icon: 'download' },
];

// Everything for getting GCs into the list, in one place like a settings window.
export default function AddGcsModal({
  open, onClose, tab, onTab, gcs, editing, onEdited, automation, busy, collecting, collectNote, onCollect, onNames, say,
  sheetUrl, onSheetUrl, sheetNote, syncing, onSync, onCopyLinks,
}) {
  const [raw, setRaw] = useState('');
  const [error, setError] = useState('');
  const importRef = useRef(null);

  // Editing a GC puts its link back in the box.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) { setRaw(editing.name ? editing.name + ', ' + editing.link : editing.link); setError(''); }
    else if (wasEditing.current) setRaw('');
    wasEditing.current = !!editing;
  }, [editing]);

  const ready = raw.split('\n').filter(l => /https:\/\/\S+/.test(l)).length;
  const sheetLink = /^https:\/\/docs\.google\.com\/spreadsheets\//.test(sheetUrl) ? sheetUrl : '';

  function submit(e) {
    e.preventDefault();
    setError('');
    const { good, bad } = parseLines(raw);
    if (!good.length && !bad.length) return setError('Paste the GC link.');
    if (editing) {
      if (good.length !== 1 || bad.length) return setError('Use one line only: the Messenger link, with a name first if you want one.');
      gcs.patch(editing.id, { link: good[0].link, name: good[0].name || editing.name });
      setRaw('');
      onEdited();
      return onClose();
    }
    const { added, skipped } = gcs.add(good);
    setRaw(bad.join('\n'));
    if (bad.length) setError('These lines were not saved. Each needs a Messenger or Facebook link.');
    else if (skipped) setError(`${plural(skipped, 'link')} already in your list, so not added again.`);
    else if (added.length) { say(`Added ${plural(added.length, 'GC')}.`); }
    const unnamed = added.filter(a => !a.name).map(a => a.id);
    if (unnamed.length && automation) onNames(unnamed);
  }

  function exportList() {
    const list = gcs.items.map(v => ({ name: v.name || '', link: v.link, on: v.on !== false, province: v.province || '', version: v.version || '', system: v.system || '' }));
    if (!list.length) return say('There are no GCs to export yet.');
    const blob = new Blob([JSON.stringify({ app: 'eblast', version: 2, exported: new Date().toISOString(), gcs: list }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'gc-list.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say(`Exported ${plural(list.length, 'GC')} to gc-list.json.`);
  }

  async function importList(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const wrong = () => say('That file is not a GC list. Choose the gc-list.json made by Export list.');
    let data;
    try { data = JSON.parse(await file.text()); } catch { return wrong(); }
    const list = Array.isArray(data) ? data : Array.isArray(data && data.gcs) ? data.gcs : null;
    if (!list) return wrong();
    const valid = [];
    let bad = 0;
    for (const g of list) {
      const link = g && okLink(String(g.link || ''));
      if (link) valid.push({ link, name: String(g.name || '').trim().slice(0, 100), on: g.on !== false });
      else bad++;
    }
    const byKey = new Map(gcs.items.filter(v => v.link).map(v => [threadKey(v.link), v]));
    let named = 0;
    const patches = {};
    for (const g of valid) {
      const have = byKey.get(threadKey(g.link));
      if (have && g.name && !have.name) { patches[have.id] = { name: g.name }; named++; }
    }
    if (named) gcs.patchMany(patches);
    const { added, skipped } = gcs.add(valid);
    say(`Imported: ${plural(added.length, 'new GC')}${named ? `, ${plural(named, 'name')} filled in` : ''}.${skipped - named > 0 ? ` ${skipped - named} were already in your list.` : ''}${bad ? ` ${bad} had no valid link.` : ''}`);
    const unnamed = added.filter(a => !a.name).map(a => a.id);
    if (unnamed.length && automation) setTimeout(() => onNames(unnamed), 1500);
  }

  return (
    <Modal open={open} onClose={onClose} label="add-title" className="settings">
      <div className="g-head">
        <h2 id="add-title">Add GCs</h2>
        <button type="button" className="icon close" aria-label="Close" title="Close" onClick={onClose}>×</button>
      </div>
      <div className="set-body">
        <nav className="set-nav" aria-label="Ways to add GCs">
          {TABS.map(t => (
            <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
              <Icon name={t.icon} size={16} />{t.label}
            </button>
          ))}
        </nav>

        <div className="set-pane">
          {tab === 'sheet' && (
            <section>
              <h3>Google Sheet</h3>
              <p className="mute">Reads your LGU list: LGU Name, Province, Group Chat URL, Version and Type of System. Share the sheet as &quot;Anyone with the link can view&quot;.</p>
              <label htmlFor="sheet-url">Sheet link</label>
              <input id="sheet-url" type="text" value={sheetUrl} onChange={e => onSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" spellCheck={false} />
              <div className="row">
                <button type="button" className="blue" onClick={onSync} disabled={syncing || !automation}><Icon name="refresh" size={16} />{syncing ? 'Reading…' : 'Sync from sheet'}</button>
                {sheetLink && <a className="btn" href={sheetLink} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />Go to Sheet</a>}
                <button type="button" onClick={onCopyLinks}>Copy links column</button>
              </div>
              <p className="mute note" role="status">{sheetNote || 'To add an LGU or a Group Chat URL, open the sheet, add it, then come back and press Sync.'}</p>
            </section>
          )}

          {tab === 'collect' && (
            <section>
              <h3>Collect from Messenger</h3>
              <p className="mute">Opens Messenger in a browser window and gathers every chat link and name. A chat whose name contains an LGU from your sheet is linked to it; the others are added as new GCs.</p>
              <div className="row">
                <button type="button" className="red" onClick={onCollect} disabled={!automation || !!busy}><Icon name="download" />{collecting ? 'Collecting…' : 'Collect my GCs from Messenger'}</button>
              </div>
              <p className="mute note" role="status">{collectNote || 'You need to be logged in to Facebook. If you are not, eBlast asks you to log in first.'}</p>
            </section>
          )}

          {tab === 'paste' && (
            <form onSubmit={submit}>
              <h3>{editing ? 'Edit GC link' : 'Paste links'}</h3>
              <ol className="steps">
                <li>Open Microsoft Edge and go to facebook.com/messages.</li>
                <li>Open the GC, then copy the link from the address bar.</li>
                <li>Paste it here, one GC link per line, then click Save to list.</li>
              </ol>
              <div>
                <label htmlFor="gc-links">GC links</label>
                <GutterTextarea value={raw} onChange={setRaw} placeholder={PLACEHOLDER} describedBy="linkcount" />
                <p id="linkcount" className="mute">{ready ? `${plural(ready, 'GC link')} ready to save` : 'You can write a name before the link: LGU Sample, https://…'}</p>
              </div>
              {error && <p className="adderr" role="alert">{error}</p>}
              <div className="row">
                <button className="red" type="submit">{editing ? 'Save changes' : 'Save to list'}</button>
                {editing && <button type="button" onClick={() => { onEdited(); setRaw(''); }}>Cancel edit</button>}
              </div>
            </form>
          )}

          {tab === 'move' && (
            <section>
              <h3>Move your list to another computer</h3>
              <p className="mute">Export saves your GCs to a file. On the other computer, Import adds the ones it does not have yet.</p>
              <div className="row">
                <button type="button" onClick={exportList}><Icon name="download" size={16} />Export list</button>
                <button type="button" onClick={() => importRef.current.click()}><Icon name="upload" size={16} />Import list</button>
                <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={importList} />
              </div>
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}
