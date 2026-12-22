import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';

const MAC_CMD = 'curl -fsSL ' + new URL('install-mac.sh', location.href.split(/[?#]/)[0]).href + ' | bash';

// One-time setup shown on the hosted page when the app on this computer is not running.
function InstallSteps() {
  const [os, setOs] = useState(/Mac/i.test(navigator.platform || navigator.userAgent) && !/iPhone|iPad/i.test(navigator.userAgent) ? 'mac' : 'win');
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(MAC_CMD); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* the command is shown to copy by hand */ } };
  return (
    <div className="setupbox install">
      <p className="mute">Installing takes about a minute and only needs to be done once. The app does not keep running in the background: this page starts it when you open the page.</p>
      <div className="tabs" role="tablist" aria-label="Your computer">
        {[['win', 'Windows'], ['mac', 'Mac']].map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={os === k} className={os === k ? 'on' : ''} onClick={() => setOs(k)}>{label}</button>
        ))}
      </div>
      {os === 'win' ? (
        <ol className="install-steps">
          <li>
            <span>Click <b>Download Installer</b>.</span>
            <a className="red btn" href={import.meta.env.BASE_URL + 'eBlast-Installer.bat'} download="eBlast-Installer.bat">Download Installer</a>
          </li>
          <li><span>Open the downloaded file and let it finish. If Windows or your browser warns about it, choose <b>Keep</b> / <b>Run anyway</b>.</span></li>
          <li>
            <span>When it says <b>Done</b>, click <b>REFRESH</b>.</span>
            <button type="button" className="btn" onClick={() => location.reload()}>REFRESH</button>
          </li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li><span>Open <b>Terminal</b> (press <kbd>⌘</kbd> + <kbd>Space</kbd>, type Terminal, press Enter).</span></li>
          <li>
            <span>Click <b>Copy command</b>, paste it in Terminal (<kbd>⌘</kbd> + <kbd>V</kbd>) and press Enter.</span>
            <code className="cmd">{MAC_CMD}</code>
            <button type="button" className="red btn" onClick={copy}>{copied ? 'Copied!' : 'Copy command'}</button>
          </li>
          <li>
            <span>When it says <b>Done</b>, click <b>REFRESH</b>.</span>
            <button type="button" className="btn" onClick={() => location.reload()}>REFRESH</button>
          </li>
        </ol>
      )}
      <p className="note-box"><b>{os === 'mac' ? 'Mac users' : 'Before you start'}: you need one of these browsers installed</b> — Microsoft Edge, Google Chrome or Brave (Vivaldi and Opera also work). Safari and Firefox cannot be used for sending.</p>
      <p className="mute">This page also reconnects by itself once the app is running.</p>
    </div>
  );
}

// Shown on the hosted page, every time, until the eBlast app on this computer is found. It cannot be closed.
// Asks the computer to open the eBlast app through the eblast:// link the installer set up.
function startApp() {
  const a = document.createElement('a');
  a.href = 'eblast://start';
  document.body.append(a);
  a.click();
  a.remove();
}

function AppStart({ tried, start }) {
  return (
    <>
      <p className="mute">eBlast sends from a small app on your computer. This page starts it for you, and it closes a few minutes after you leave the page.</p>
      <button type="button" className="red btn" onClick={start}>Start eBlast</button>
      <p className="mute">{tried ? 'Starting… if your browser asks to open "eBlast Launcher", click Allow (tick "Always allow"). This list updates by itself.' : 'Already installed? Click Start eBlast.'}</p>
      <p className="first-time"><b>First time on this computer?</b> Install it once:</p>
      <InstallSteps />
    </>
  );
}

const IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent) && !/iPhone|iPad/i.test(navigator.userAgent);

const MEMBER_KEY = 'blast:setup-member';
const readMember = () => { try { return localStorage.getItem(MEMBER_KEY) === '1'; } catch { return false; } };

// The setup checklist: what eBlast needs before it can send, with a button for each step that is not done.
// It opens by itself on every visit while the app is not running, and can always be closed or reopened from the header.
export function useSetup({ online, auth, browsers, hasGcs }) {
  const [member, setMember] = useState(readMember);
  const setMemberOk = v => { setMember(v); try { localStorage.setItem(MEMBER_KEY, v ? '1' : '0'); } catch { /* not saved */ } };
  const up = online === true;
  const steps = [
    { id: 'app', title: 'Install and start the eBlast app', done: up },
    { id: 'browser', title: 'A supported browser is installed', done: up && (browsers || []).length > 0, needsApp: true },
    { id: 'fb', title: 'Log in to Facebook', done: up && auth?.state === 'ok', needsApp: true },
    { id: 'gcs', title: 'Add your group chats', done: !!hasGcs },
    { id: 'member', title: 'Your Facebook account is inside those GCs', done: member },
  ];
  return { steps, member, setMemberOk, doneCount: steps.filter(x => x.done).length, total: steps.length };
}

export default function SetupModal({ open, onClose, setup, online, auth, browsers, busy, onLogin, onCheck, onAddGcs }) {
  const ref = useRef(null);
  const [tried, setTried] = useState(false);
  const start = () => { startApp(); setTried(true); };
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open && online === false) { startApp(); setTried(true); } // try right away; the button is for browsers that need a click
    if (!open) setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const { steps, member, setMemberOk, doneCount, total } = setup;
  const current = steps.findIndex(x => !x.done);

  const body = {
    app: (
      <>
        <p className="mute appname">
          {IS_MAC
            ? <>Find it in <b>Activity Monitor</b> as <b>node</b>.</>
            : <>Find it in <b>Task Manager</b> as <b>Node.js JavaScript Runtime</b> (<code>node.exe</code> in the Details tab).</>}
          {' '}It runs only while this page is open.
        </p>
        {!steps[0].done && <AppStart tried={tried} start={start} />}
      </>
    ),
    browser: online === true && !steps[1].done && (
      <p className="mute">Install <b>Microsoft Edge</b>, <b>Google Chrome</b> or <b>Brave</b> (Vivaldi and Opera also work). Safari and Firefox cannot be used for sending.</p>
    ),
    fb: online === true && !steps[2].done && (
      <>
        <p className="mute">{auth?.state === 'logging-in' ? 'Waiting for you to log in in the browser window that opened…' : 'A browser window opens on Facebook. Log in there once; eBlast remembers it.'}</p>
        {auth?.state !== 'logging-in' && (
          <button type="button" className="red btn" disabled={!!busy} onClick={auth?.state === 'required' ? onLogin : onCheck}>{auth?.state === 'required' ? 'Log in to Facebook' : 'Check Facebook login'}</button>
        )}
      </>
    ),
    gcs: !steps[3].done && (
      <>
        <p className="mute">Load your Google Sheet, collect your chats from Messenger, or paste GC links.</p>
        <button type="button" className="btn" onClick={() => { onClose(); onAddGcs(); }}>Add GCs</button>
      </>
    ),
    member: (
      <label className="check">
        <input type="checkbox" checked={member} onChange={e => setMemberOk(e.target.checked)} />
        I made sure the Facebook account eBlast uses is a member of every group chat I send to. Otherwise that GC cannot be found and fails with "Not in this GC".
      </label>
    ),
  };

  const detail = {
    app: steps[0].done ? 'Running on this computer.' : '',
    browser: !online ? 'Needs step 1 first.' : steps[1].done ? 'Found: ' + browsers.join(', ') + '.' : 'None found.',
    fb: !online ? 'Needs step 1 first.' : steps[2].done ? 'Logged in.' : '',
    gcs: steps[3].done ? 'Your list has GCs.' : '',
    member: steps[4].done ? 'Confirmed.' : '',
  };

  return (
    <dialog ref={ref} className="confirm install-modal setup-modal" aria-labelledby="setup-title" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="c-body">
          <div className="setup-head">
            <h2 id="setup-title">Setup checklist</h2>
            <button type="button" className="icon" aria-label="Close" title="Close" onClick={onClose}><Icon name="close" size={18} /></button>
          </div>
          <p className="mute">{doneCount} of {total} done{doneCount === total ? '. You are ready to send.' : '. Finish each step, top to bottom.'}</p>
          <div className="meter" aria-hidden="true"><i style={{ width: (doneCount / total) * 100 + '%' }} /></div>

          <ol className="stepper">
            {steps.map((st, i) => {
              const state = st.done ? 'done' : i === current ? 'now' : 'wait';
              const blocked = st.needsApp && !online;
              return (
                <li key={st.id} className={'sstep ' + state + (blocked ? ' blocked' : '')}>
                  <span className="dot" aria-hidden="true">{st.done ? <Icon name="check" size={14} /> : i + 1}</span>
                  <div className="sbody">
                    <b>{st.title}</b>
                    {detail[st.id] && <small className="mute"> {detail[st.id]}</small>}
                    {!blocked && body[st.id] ? <div className="sextra">{body[st.id]}</div> : null}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="row end">
            {online !== true && <small className="mute grow">This window shows again every time you open eBlast, until the app is installed.</small>}
            <button type="button" onClick={onClose}>{doneCount === total ? 'Done' : 'Close for now'}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
