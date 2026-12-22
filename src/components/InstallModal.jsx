import { useEffect, useRef, useState } from 'react';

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

export default function InstallModal({ open }) {
  const ref = useRef(null);
  const [tried, setTried] = useState(false);
  const start = () => { startApp(); setTried(true); };
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) { startApp(); setTried(true); } // try right away; the button below is for browsers that need a click
    else setTried(false);
  }, [open]);
  return (
    <dialog ref={ref} className="confirm install-modal" aria-labelledby="install-title" onCancel={e => e.preventDefault()}>
      {open && (
        <div className="c-body">
          <h2 id="install-title">Start the eBlast app</h2>
          <p className="mute">eBlast sends from a small app on your computer. This page starts it for you, and it closes a few minutes after you leave this page.</p>
          <div className="setupbox install">
            <button type="button" className="red btn" onClick={start}>Start eBlast</button>
            <p className="mute">{tried ? 'Starting… if your browser asks to open "eBlast Launcher", click Allow (tick "Always allow"). This window closes by itself when it is running.' : 'Click Start eBlast.'}</p>
          </div>
          <h3 className="first-time">First time on this computer? Install it once</h3>
          <InstallSteps />
        </div>
      )}
    </dialog>
  );
}
