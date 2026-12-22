import { useEffect, useRef } from 'react';

// A native <dialog> that opens and closes with the `open` prop.
export function Modal({ open, onClose, label, children, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} aria-labelledby={label} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open && children}
    </dialog>
  );
}

// "Send this to N GCs?" before anything goes out.
export function ConfirmDialog({ ask, onYes, onNo }) {
  return (
    <Modal open={!!ask} onClose={onNo} label="confirm-title" className="confirm">
      {ask && (
        <div className="c-body">
          <h2 id="confirm-title">{ask.title}</h2>
          <p>{ask.body}</p>
          {ask.preview && <pre className="preview">{ask.preview}</pre>}
          <p className="mute">A browser window opens and sends for you. Do not use it while it runs.</p>
          <p className="note-box"><b>Your Facebook account must be a member of each GC.</b> If it is not, that GC cannot be found and is marked &quot;Not in this GC&quot;; the others still go out.</p>
          <div className="row end">
            <button type="button" onClick={onNo}>Cancel</button>
            <button type="button" className="red" onClick={onYes} autoFocus>{ask.yes}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function GuideDialog({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} label="guide-title" className="guide">
      <div className="g-head">
        <h2 id="guide-title">How eBlast works</h2>
        <button type="button" className="icon close" aria-label="Close" title="Close" onClick={onClose}>×</button>
      </div>
      <div className="g-body">
        <section>
          <h3>1. Log in once</h3>
          <ol className="steps">
            <li><span>Click <b>Log in to Facebook</b> (the red box appears when you are logged out). A browser window opens on Facebook.</span></li>
            <li><span>Log in there. eBlast notices and closes the window. You stay logged in for next time.</span></li>
            <li><span>If you ever send while logged out, eBlast stops, comes back here and asks you to log in first. Nothing is typed into a logged out page.</span></li>
          </ol>
        </section>
        <section>
          <h3>2. Get your GCs in</h3>
          <ul className="dots">
            <li><b>Collect my GCs from Messenger</b> reads your chat list and adds every chat with its name. Tick the ones you want.</li>
            <li>Or paste GC links yourself, one per line, with a name first if you like.</li>
            <li>Use <b>Export list</b> and <b>Import list</b> to move your list to another computer.</li>
          </ul>
        </section>
        <section>
          <h3>3. Send</h3>
          <ul className="dots">
            <li>Write your message. Type <code>@LGU</code> where each GC&apos;s name should go.</li>
            <li><b>Send to all</b> sends to every GC that was not sent yet. <b>Send to selected</b> sends only to the ticked ones.</li>
            <li>Attach photos or files if needed. Do not use the browser window while it sends. The bar at the bottom shows who was sent to.</li>
            <li>Speed sets the pause between GCs. Faster finishes sooner but looks less human to Facebook.</li>
            <li>Facebook does not allow automated messages from a personal account and may restrict it. Keep the list to your real GCs.</li>
          </ul>
        </section>
        <section>
          <h3>Start by itself, or stop it</h3>
          <p className="mute">In the eBlast folder, <code>npm run autostart:on</code> makes eBlast start hidden each time you log in to Windows, and <code>npm run autostart:off</code> stops it and removes the auto-start.</p>
        </section>
      </div>
    </Modal>
  );
}
