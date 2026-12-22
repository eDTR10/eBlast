import { useEffect, useMemo, useRef, useState } from 'react';
import AddGcsModal from './components/AddGcsModal.jsx';
import { ConfirmDialog, GuideDialog } from './components/Dialogs.jsx';
import GcList, { NO_FILTERS } from './components/GcList.jsx';
import Header from './components/Header.jsx';
import LoginBanner from './components/LoginBanner.jsx';
import MessageBuilder from './components/MessageBuilder.jsx';
import Preview from './components/Preview.jsx';
import ProgressDock from './components/ProgressDock.jsx';
import SendPanel from './components/SendPanel.jsx';
import { useGcs } from './hooks/useGcs.js';
import { useServer } from './hooks/useServer.js';
import { useTheme } from './hooks/useTheme.js';
import { api, HOSTED } from './lib/api.js';
import SetupModal, { useSetup } from './components/SetupModal.jsx';
import { copyText } from './lib/clipboard.js';
import { missingFor, okLink, plural } from './lib/links.js';

const SPEED_KEY = 'blast:speed';
const IDLE_AUTH = { state: 'unknown', note: '' };

export default function App() {
  const gcs = useGcs();
  const { status, online, refresh } = useServer();
  const [theme, setTheme] = useTheme();
  const [files, setFiles] = useState([]);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [ask, setAsk] = useState(null); // the "send to N GCs?" question
  const [guide, setGuide] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [addTab, setAddTab] = useState('sheet');
  const [dockClosed, setDockClosed] = useState(false);
  const [jobSeen, setJobSeen] = useState(false); // a send ran (or is running) in this visit
  const [collectSeen, setCollectSeen] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [listOpen, setListOpen] = useState(false); // the Your GCs accordion
  const [tabPicked, setTabPicked] = useState('V1'); // which version's message is being edited (when versions have their own)
  const [previewId, setPreviewId] = useState('');
  const [sheetUrl, setSheetUrl] = useState(() => { try { return localStorage.getItem('blast:sheet') || ''; } catch { return ''; } });
  const [sheetNote, setSheetNote] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [pickedSpeed, setPickedSpeed] = useState(() => { try { return localStorage.getItem(SPEED_KEY); } catch { return null; } });

  const say = setNotice;
  const auth = status?.auth ?? IDLE_AUTH;
  const job = status?.job;
  const names = status?.names;
  const collect = status?.collect;
  const busy = status?.busy ?? null;
  const sending = busy === 'send';
  const automation = online !== false;
  const speed = pickedSpeed || status?.speed || 'balanced';
  const allItems = gcs.items;
  const theSheet = sheetUrl || status?.sheetUrl || '';

  // ---- Progress of the current send, shown on the rows ----
  const showJob = !!job && (job.running || jobSeen);
  const live = showJob ? job.results : {};

  // ---- The list the person is looking at. Every button below works on exactly these GCs. ----
  const audience = filters.version; // all | V1 | V2
  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return allItems.filter(v => {
      if (audience !== 'all' && v.version !== audience) return false;
      if (filters.province !== 'all' && (v.province || '').toLowerCase() !== filters.province.toLowerCase()) return false;
      if (filters.pick === 'selected' && v.on === false) return false;
      if (filters.pick === 'unselected' && v.on !== false) return false;
      const r = live[v.id];
      if (filters.status === 'todo' && v.done) return false;
      if (filters.status === 'sent' && !v.done) return false;
      if (filters.status === 'failed' && !(r && (r.state === 'failed' || r.state === 'skipped'))) return false;
      if (filters.status === 'nolink' && okLink(v.link)) return false;
      if (q && ![v.name, v.province, v.version, v.system, v.link].some(f => (f || '').toLowerCase().includes(q))) return false;
      return true;
    });
  }, [allItems, filters, audience, live]);
  const items = visible;
  const versionCounts = { all: allItems.length, V1: allItems.filter(v => v.version === 'V1').length, V2: allItems.filter(v => v.version === 'V2').length };
  // One entry per province, even when the sheet spells it with different capitals ("Lanao del Norte" / "Lanao Del Norte").
  const provinces = useMemo(() => [...new Map(allItems.filter(v => v.province).map(v => [v.province.toLowerCase(), v.province])).values()].sort((a, b) => a.localeCompare(b)), [allItems]);

  // The message being edited: with separate messages it follows the Version filter, otherwise it is the one message.
  const tab = audience !== 'all' ? audience : tabPicked;
  const editKey = gcs.split ? tab : 'all';
  const editText = gcs.split ? gcs.texts[tab] : gcs.text;

  // ---- Counts ----
  const selected = items.filter(v => v.on !== false);
  const selectedTodo = selected.filter(v => !v.done && okLink(v.link));
  const allTodo = items.filter(v => !v.done && okLink(v.link));
  const nextGc = selectedTodo[0] ? { id: selectedTodo[0].id, name: selectedTodo[0].name, href: okLink(selectedTodo[0].link) } : null;
  const nameOf = id => allItems.find(v => v.id === id)?.name || 'Unnamed GC';
  const nameList = useMemo(() => [...new Set(allItems.map(v => v.name).filter(Boolean))], [allItems]);
  const sentCount = allItems.filter(v => v.done).length;
  const pickedCount = allItems.filter(v => v.on !== false).length;
  const noLinkCount = allItems.filter(v => !okLink(v.link)).length;
  const summary = allItems.length ? `${pickedCount} selected · ${sentCount} sent${noLinkCount ? ` · ${noLinkCount} no link yet` : ''}` : 'No GCs yet. Open Add GCs.';
  const filterWords = [audience !== 'all' && audience, filters.province !== 'all' && filters.province, filters.status !== 'all' && 'filtered', filters.q && 'search'].filter(Boolean);
  const scope = filterWords.length ? `Only: ${filterWords.join(' · ')}` : '';

  // ---- Bring the server's results into the list ----
  const applied = useRef(new Set());
  useEffect(() => {
    if (!job || !showJob) return;
    const patches = {};
    for (const [id, r] of Object.entries(job.results)) {
      const key = id + ':' + r.at;
      if (r.state !== 'sent' || applied.current.has(key)) continue;
      applied.current.add(key);
      patches[id] = { done: r.at, sent: true };
    }
    if (Object.keys(patches).length) gcs.patchMany(patches);
  }, [job]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!names) return;
    const patches = {};
    for (const [id, r] of Object.entries(names.results)) {
      const key = 'name:' + id + ':' + r.name;
      if (r.state !== 'done' || applied.current.has(key)) continue;
      applied.current.add(key);
      const v = allItems.find(g => g.id === id);
      if (v && !v.name) patches[id] = { name: r.name };
    }
    if (Object.keys(patches).length) gcs.patchMany(patches);
  }, [names]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chats found while collecting: a chat that matches an LGU in the sheet is linked to it; the others are added
  // as new GCs, not selected (the list also holds one-to-one chats).
  const mergedLinks = useRef(new Set());
  const collectAdded = useRef(0);
  const collectMatched = useRef(0);
  const wasCollecting = useRef(false);
  useEffect(() => {
    if (!collect || !collectSeen) return;
    if (collect.running && !wasCollecting.current) { mergedLinks.current = new Set(); collectAdded.current = 0; collectMatched.current = 0; }
    wasCollecting.current = collect.running;
    const fresh = collect.found.filter(g => g.name !== undefined && !mergedLinks.current.has(g.link));
    if (!fresh.length) return;
    fresh.forEach(g => mergedLinks.current.add(g.link));
    const { matched, rest } = gcs.attachLinks(fresh);
    collectMatched.current += matched;
    collectAdded.current += gcs.add(rest, false).added.length;
  }, [collect, collectSeen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Say what happened when a task ends ----
  const prev = useRef(null);
  useEffect(() => {
    if (!status) return;
    const p = prev.current;
    if (p) {
      if (p.sending && !job.running) {
        const rs = Object.values(job.results);
        const sent = rs.filter(r => r.state === 'sent').length;
        const notSent = rs.length - sent;
        if (job.phase === 'login-required') say('Facebook is not logged in, so eBlast stopped and came back here. Log in first, then send again.');
        else say((job.note && job.note !== 'Stopped.' ? job.note + ' ' : '') + (job.note === 'Stopped.' ? 'Stopped. ' : '') + `Sent ${sent} of ${rs.length}.` + (notSent ? ` ${notSent} not sent; see the list.` : ''));
      }
      if (p.collecting && !collect.running) {
        say(collect.found.length ? `Found ${plural(collect.found.length, 'chat')}: ${collectMatched.current} linked to LGUs in your sheet, ${collectAdded.current} new in your list.` : collect.note);
      }
      if (p.login === 'logging-in' && auth.state === 'ok') say('Logged in to Facebook. You can send now.');
      if (p.login === 'logging-in' && auth.state === 'required') say(auth.note || 'Not logged in yet.');
    }
    prev.current = { sending: job.running, collecting: collect.running, login: auth.state };
    if (job.running) { setJobSeen(true); setDockClosed(false); }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the browser works, its own progress text replaces the last message.
  const liveNote = job?.running ? job.note || `Sending to ${plural(Object.keys(job.results).length, 'GC')}… Leave the browser window open. Your Facebook account must be inside each GC, or that GC fails with "Not in this GC".`
    : collect?.running ? collect.note + ' Only the chats your account is in appear here.'
    : names?.running ? names.note || 'Getting the GC names… A browser window opens for a moment. Your account must be inside each GC to read its name.'
    : null;

  // ---- Actions ----
  const run = (promise, fallback) => promise.then(refresh).catch(e => { say(e.login ? 'Log in to Facebook first.' : fallback + e.message); refresh(); });
  const logIn = () => run(api.post('login'), 'Could not open the browser: ');
  const checkLogin = () => run(api.post('auth/check'), 'Could not check: ');

  // Setup checklist: opens by itself every time the app is not found: when the page opens, and again whenever the app
  // goes away later (for example it stopped after the page sat idle). It can be closed, and reopened from the header.
  const setup = useSetup({ online, auth, browsers: status?.browsers || [], hasGcs: allItems.length > 0 });
  const lastOnline = useRef(null);
  useEffect(() => {
    if (online === false && lastOnline.current !== false) setSetupOpen(true);
    lastOnline.current = online;
  }, [online]);
  const stop = () => { api.post('stop').catch(() => {}); if (sending) say('Stopping after this GC…'); };
  const collectGcs = () => { setCollectSeen(true); run(api.post('collect'), 'Could not collect: '); };
  const openAdd = tab => { setAddTab(tab); setAddOpen(true); };

  function requestNames(ids) {
    const list = ids.map(id => allItems.find(v => v.id === id)).filter(v => v && !v.name && okLink(v.link));
    if (!list.length) return;
    run(api.post('names', { items: list.map(v => ({ id: v.id, link: okLink(v.link) })) }), 'Could not get the GC names: ');
  }
  const getAllNames = () => {
    const need = allItems.filter(v => !v.name && v.link);
    return need.length ? requestNames(need.map(v => v.id)) : say('Every GC already has a name.');
  };

  // The name box is inside the accordion, so open it first.
  function focusName(id) {
    setListOpen(true);
    setTimeout(() => { const el = document.querySelector(`[data-id="${id}"] .lgu`); el?.scrollIntoView({ block: 'center' }); el?.focus(); }, 80);
  }

  // Reads the LGU sheet and puts its rows in the list.
  async function syncSheet() {
    const url = theSheet.trim();
    if (!url) { openAdd('sheet'); return setSheetNote('Paste the link of your Google Sheet first.'); }
    setSyncing(true);
    setSheetNote('Reading the sheet…');
    try {
      const { rows } = await api.post('sheet', { url });
      const r = gcs.syncSheet(rows);
      try { localStorage.setItem('blast:sheet', url); } catch { /* not saved */ }
      const noLink = rows.filter(x => !x.link).length;
      const msg = `Read ${plural(rows.length, 'LGU')}: ${r.added} new, ${r.updated} updated.${noLink ? ` ${noLink} have no Group Chat URL yet; use Collect my GCs to link them.` : ''}`;
      setSheetNote(msg);
      say(msg);
    } catch (e) {
      const msg = 'Could not read the sheet: ' + e.message;
      setSheetNote(msg);
      say(msg);
    }
    setSyncing(false);
  }

  // The Group Chat URL column, in sheet order, ready to paste back into the sheet.
  async function copyLinks() {
    const rows = allItems.filter(v => v.sheetKey);
    if (!rows.length) return setSheetNote('Read the sheet first.');
    const ok = await copyText(rows.map(v => v.link || '').join('\n'));
    setSheetNote(ok ? `Copied ${plural(rows.filter(v => v.link).length, 'link')} (one line per sheet row). Paste them into the Group Chat URL column.` : 'Could not copy.');
  }

  // Send to all (every GC shown that was not sent yet) or Send to selected (the ticked ones shown). Asks first.
  // which: 'all' | 'selected' | 'resend' (the selected ones again, even if sent) | 'one' (a single GC, again)
  function startSend(which, only) {
    const pool = which === 'all' ? allTodo : which === 'selected' ? selectedTodo : which === 'resend' ? selected.filter(v => okLink(v.link)) : only ? [only] : [];
    const unlinked = items.filter(v => !okLink(v.link)).length;
    if (!pool.length && unlinked && which !== 'one') return say(`${plural(unlinked, 'GC')} ${unlinked === 1 ? 'has' : 'have'} no Messenger link yet, so nothing can be sent. Use Add GCs, then Collect my GCs from Messenger to link them to the sheet, or paste the links.`);
    if (!pool.length) return say(which === 'all' ? 'No GCs left to send to. Press New round to send again.' : which === 'selected' ? 'No selected GCs left to send to. Tick some GCs, or use Resend.' : 'Tick the GCs to resend to first.');
    // Each GC gets the message of its version. A GC with nothing to send (no message written for its version) is left out.
    const todo = pool.filter(v => gcs.textFor(v).trim() || files.length);
    const skipped = pool.length - todo.length;
    if (!todo.length) return say(gcs.split ? 'Write the message for the version you are sending to (V1 / V2), or attach a file.' : 'Write a message or attach a file first.');
    if (auth.state === 'required') return say('Log in to a Facebook account first. Use the red box at the top.');
    for (const v of todo) {
      const missing = missingFor(gcs.textFor(v), v);
      if (missing) { say(`${v.name || 'A GC'} has no ${missing}, but the message uses it. Fill it in, or take it out of the message.`); focusName(v.id); return; }
    }
    const versions = [...new Set(todo.map(v => v.version).filter(Boolean))].sort();
    const what = [gcs.split ? `the ${versions.join(' and ') || 'version'} message${versions.length > 1 ? 's' : ''}` : gcs.text.trim() && 'this message', files.length && plural(files.length, 'file')].filter(Boolean).join(' and ');
    const again = which === 'resend' || which === 'one';
    const to = which === 'all' ? 'every GC shown that was not sent yet' : which === 'one' ? (todo[0].name || 'this GC') : 'the selected GCs shown';
    const first = todo[0];
    setAsk({
      title: `${again ? 'Resend' : 'Send'} to ${plural(todo.length, 'GC')}?`,
      body: `eBlast will ${again ? 'send again' : 'send'} ${what} to ${to}${scope ? ` (${scope.toLowerCase()})` : ''}${again ? ', even if it was already sent' : ''}, from your Facebook account.${skipped ? ` ${plural(skipped, 'GC')} left out: no message written for their version.` : ''}`,
      preview: gcs.textFor(first).trim() ? `${first.name}${first.version ? ' · ' + first.version : ''}\n\n` + gcs.messageFor(first).trim().slice(0, 400) : '',
      yes: `Send to ${todo.length}`,
      todo,
    });
  }

  async function doSend(todo) {
    setAsk(null);
    try {
      const ids = [];
      for (const [i, f] of files.entries()) { say(`Preparing file ${i + 1} of ${files.length}…`); ids.push(await api.upload(f)); }
      setJobSeen(true);
      setDockClosed(false);
      await api.post('send', { speed, files: ids, items: todo.map(v => ({ id: v.id, link: okLink(v.link), text: gcs.messageFor(v) })) });
      say('Opening the browser…');
    } catch (e) {
      say(e.login ? 'Log in to a Facebook account first. Use the red box at the top.' : 'Could not start: ' + e.message);
    }
    refresh();
  }

  // One at a time: copy the message and open the GC; paste it yourself.
  const lastOpen = useRef(0);
  async function openOne(e, v) {
    if (busy) { e.preventDefault(); return say('Wait until the browser finishes its current task.'); }
    if (!okLink(v.link)) { e.preventDefault(); return say((v.name || 'This GC') + ' has no GC link yet. Sync a sheet that has its URL, or use Collect my GCs.'); }
    if (v.done || Date.now() - lastOpen.current < 1500) { e.preventDefault(); if (v.done) say((v.name || 'This GC') + ' was already opened. Use Undo to send it again.'); return; }
    if (!gcs.textFor(v).trim()) { e.preventDefault(); say(gcs.split ? `Write the ${v.version || 'version'} message first.` : 'Write the announcement first.'); return; }
    const missing = missingFor(gcs.textFor(v), v);
    if (missing) { e.preventDefault(); say(`This GC has no ${missing}, but the message uses it.`); focusName(v.id); return; }
    lastOpen.current = Date.now();
    const copied = copyText(gcs.messageFor(v));
    setTimeout(() => gcs.patch(v.id, { done: Date.now() }), 0);
    const ok = await copied;
    say(ok ? `Opened ${v.name || 'the GC'}. Press Ctrl+V, then Enter to send.${files.length ? ' Attach your files in the GC too.' : ''}` : `Opened ${v.name || 'the GC'}, but the message was not copied. Copy the announcement above, then paste it in the GC.`);
  }

  function setSpeed(s) {
    setPickedSpeed(s);
    try { localStorage.setItem(SPEED_KEY, s); } catch { /* not saved */ }
  }

  function newRound() {
    if (sending) return say('Wait until sending finishes, or press Stop.');
    gcs.newRound();
    setJobSeen(false);
    say('Ready for a new announcement.');
    document.getElementById('message')?.focus();
  }

  const showBanner = online && (auth.state === 'required' || auth.state === 'logging-in');

  return (
    <main>
      <Header
        online={online} auth={auth} busy={busy} theme={theme} onTheme={setTheme}
        onLogin={logIn} onCheck={checkLogin} onGuide={() => setGuide(true)}
        onAdd={() => openAdd('sheet')} sheetUrl={theSheet} onSheetSetup={() => openAdd('sheet')}
        setup={setup} onSetup={() => setSetupOpen(true)}
      />

      {showBanner && <LoginBanner auth={auth} busy={busy} onLogin={logIn} onCancel={stop} />}

      <div className="layout">
        <div className="stack">
          <MessageBuilder
            text={editText}
            onText={t => gcs.setText(t, editKey)}
            names={nameList}
            files={files}
            onFiles={setFiles}
            sending={sending}
            say={say}
            automation={automation}
            date={gcs.date}
            onDate={gcs.setDate}
            split={gcs.split}
            onSplit={gcs.setSplit}
            tab={tab}
            onTab={setTabPicked}
            tabLocked={audience !== 'all'}
            audience={audience}
            versionCounts={versionCounts}
            texts={gcs.texts}
          />
          <Preview
            gcs={items}
            gcId={previewId}
            onGcId={setPreviewId}
            messageFor={gcs.messageFor}
            textFor={gcs.textFor}
            split={gcs.split}
            files={files}
            date={gcs.date}
          />
        </div>

        <div className="stack sticky">
          <SendPanel
            left={selectedTodo.length}
            selectedCount={selected.length}
            allCount={items.length}
            selectedTodo={selectedTodo.length}
            allTodo={allTodo.length}
            resendCount={selected.filter(v => v.done && okLink(v.link)).length}
            nextGc={nextGc}
            scope={scope}
            automation={automation}
            busy={busy}
            sending={sending}
            speed={speed}
            onSpeed={setSpeed}
            onSendAll={() => startSend('all')}
            onSendSelected={() => startSend('selected')}
            onResendSelected={() => startSend('resend')}
            onStop={stop}
            onOpenNext={e => nextGc && openOne(e, allItems.find(v => v.id === nextGc.id))}
            notice={liveNote ?? notice}
            online={online}
            hosted={HOSTED}
          />
        </div>
      </div>

      <GcList
          open={listOpen}
          onToggle={() => setListOpen(o => !o)}
          summary={summary}
          items={items}
          total={allItems.length}
          filters={filters}
          onFilters={setFilters}
          provinces={provinces}
          versionCounts={versionCounts}
          live={live}
          naming={names?.results ?? {}}
          locked={sending}
          automation={automation}
          busy={busy}
          onSelect={gcs.select}
          onNewRound={newRound}
          onGetNames={getAllNames}
          onSync={syncSheet}
          syncing={syncing}
          onPatch={gcs.patch}
          onRemove={id => { if (editing?.id === id) setEditing(null); gcs.remove(id); }}
          onEdit={v => { setEditing(v); openAdd('paste'); }}
          onOpen={openOne}
          onResend={v => startSend('one', v)}
        />

      {showJob && !dockClosed && <ProgressDock job={job} nameOf={nameOf} onStop={stop} onClose={() => setDockClosed(true)} />}
      <AddGcsModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        tab={addTab}
        onTab={setAddTab}
        gcs={gcs}
        editing={editing}
        onEdited={() => setEditing(null)}
        automation={automation}
        busy={busy}
        collecting={collect?.running}
        collectNote={collectSeen || collect?.running ? collect?.note : ''}
        onCollect={collectGcs}
        onNames={requestNames}
        say={say}
        sheetUrl={theSheet}
        onSheetUrl={setSheetUrl}
        sheetNote={sheetNote}
        syncing={syncing}
        onSync={syncSheet}
        onCopyLinks={copyLinks}
      />
      <SetupModal
        open={setupOpen} onClose={() => setSetupOpen(false)} setup={setup} online={online} auth={auth} browsers={status?.browsers || []}
        busy={busy} onLogin={logIn} onCheck={checkLogin} onAddGcs={() => openAdd('sheet')}
      />
      <ConfirmDialog ask={ask} onYes={() => doSend(ask.todo)} onNo={() => setAsk(null)} />
      <GuideDialog open={guide} onClose={() => setGuide(false)} />
    </main>
  );
}
