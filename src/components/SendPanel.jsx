import { useState } from 'react';
import { plural } from '../lib/links.js';

const SPEEDS = [
  { id: 'careful', label: 'Careful', hint: '5–10 s between GCs. Safest for your account.' },
  { id: 'balanced', label: 'Balanced', hint: '3–6 s between GCs.' },
  { id: 'fast', label: 'Fast', hint: '1–3 s between GCs. Facebook is more likely to flag the account.' },
];

// Step 3: pick the speed and send.
const MAC_CMD = 'curl -fsSL ' + new URL('install-mac.sh', location.href.split(/[?#]/)[0]).href + ' | bash';

// One-time setup shown on the hosted page when the app on this computer is not running.
function Installer() {
  const [os, setOs] = useState(/Mac/i.test(navigator.platform || navigator.userAgent) && !/iPhone|iPad/i.test(navigator.userAgent) ? 'mac' : 'win');
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(MAC_CMD); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* the command is shown to copy by hand */ } };
  return (
    <div className="setupbox install">
      <p><b>One-time setup: install the eBlast app</b></p>
      <p className="mute">This page only shows the screen. Sending happens from a small app on your computer. Installing takes about a minute and only needs to be done once.</p>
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
      <p className="mute">This page also reconnects by itself once the app is running. You need Edge, Chrome or Brave installed to send.</p>
    </div>
  );
}

export default function SendPanel({
  left, selectedCount, allCount, selectedTodo, allTodo, resendCount, nextGc, scope,
  automation, busy, sending, speed, onSpeed,
  onSendAll, onSendSelected, onResendSelected, onStop, onOpenNext, notice, online, hosted,
}) {
  const pct = selectedCount ? (100 * (selectedCount - left)) / selectedCount : 0;
  const nothing = !allCount;
  return (
    <section className="card step send">
      <div className="step-head">
        <span className="num">3</span>
        <h2>Send</h2>
        {scope && <span className="scope">{scope}</span>}
      </div>

      <div className="count">
        <div className="big">{left}</div>
        <p>{plural(left, 'GC').replace(/^\d+ /, '')} left of {selectedCount} selected</p>
        <div className="bar" aria-hidden="true"><span style={{ width: pct + '%' }} /></div>
      </div>

      <p className="note-box"><b>Before you send:</b> the Facebook account eBlast uses must be <b>inside every group chat</b> you send to. If it is not, that GC cannot be found and fails with &quot;Not in this GC&quot;; add the account to it, then Resend.</p>

      {online === false && hosted && <Installer />}
      {online === false && !hosted && (
        <div className="setupbox">
          <p><b>The eBlast app is not running on this computer</b></p>
          <p className="mute">Start it with <code>npm start</code> in the eBlast folder. This page then reconnects.</p>
        </div>
      )}

      {automation && (
        <>
          <fieldset className="speed" disabled={sending}>
            <legend>Speed</legend>
            {SPEEDS.map(s => (
              <label key={s.id} className={speed === s.id ? 'on' : ''} title={s.hint}>
                <input type="radio" name="speed" value={s.id} checked={speed === s.id} onChange={() => onSpeed(s.id)} />{s.label}
              </label>
            ))}
          </fieldset>
          <p className="mute">{SPEEDS.find(s => s.id === speed)?.hint}</p>

          {sending ? (
            <button type="button" className="send-btn stop" onClick={onStop}>Stop sending</button>
          ) : (
            <>
              <div className="send-row">
                <button type="button" className="send-btn red" onClick={onSendAll} disabled={nothing || !!busy}>
                  Send to all<small>{plural(allTodo, 'GC')}</small>
                </button>
                <button type="button" className="send-btn blue" onClick={onSendSelected} disabled={nothing || !!busy}>
                  Send to selected<small>{plural(selectedTodo, 'GC')}</small>
                </button>
              </div>
              <button type="button" className="resend-btn" onClick={onResendSelected} disabled={!resendCount || !!busy}>
                Resend to selected<small>{plural(resendCount, 'GC')}, even if already sent</small>
              </button>
            </>
          )}
          <p className="mute">eBlast opens Messenger in its own browser window and sends for you. If Facebook is not logged in, it comes back here and asks you to log in first.</p>
        </>
      )}

      {nextGc
        ? <a className="btn next" href={nextGc.href} target="_blank" rel="noopener noreferrer" onClick={onOpenNext}>{nextGc.name ? 'Open ' + nextGc.name : 'Open next GC'} (copy message)</a>
        : <span className="btn next off" aria-disabled="true">{nothing ? 'Add a GC first' : selectedCount ? 'All opened' : 'Select some GCs'}</span>}
      <p className="mute tip">Or one at a time: this opens the GC with your message copied. Press <kbd>Ctrl</kbd>+<kbd>V</kbd>, then <kbd>Enter</kbd>.</p>

      <p className="notice" role="status">{notice}</p>
    </section>
  );
}
