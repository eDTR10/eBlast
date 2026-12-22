import { okLink } from '../lib/links.js';
import Icon from './Icon.jsx';

// What the Facebook chip says for each login state.
const CHIP = {
  ok: { cls: 'ok', text: 'Facebook connected' },
  required: { cls: 'warn', text: 'Not logged in' },
  'logging-in': { cls: 'wait', text: 'Waiting for login…' },
  unknown: { cls: 'wait', text: 'Check Facebook login' },
};

export default function Header({ online, auth, busy, theme, onTheme, onLogin, onCheck, onGuide, onAdd, sheetUrl, onSheetSetup, setup, onSetup }) {
  const chip = online === false ? { cls: 'warn', text: 'eBlast app is not running' } : CHIP[auth?.state] || CHIP.unknown;
  // Clicking the chip fixes what it says: log in when logged out, check when unknown.
  const act = online === false || busy ? null : auth?.state === 'required' ? onLogin : auth?.state === 'unknown' || !auth ? onCheck : null;
  const sheet = okLink(sheetUrl) || (/^https:\/\/docs\.google\.com\//.test(sheetUrl || '') ? sheetUrl : '');
  return (
    <header className="hero">
      <div className="logo" aria-hidden="true"><Icon name="chat" size={30} /></div>
      <div>
        <h1>eBlast</h1>
        <p className="sub">Write one announcement, then send it to your LGU group chats: all of them, or only the ones you pick.</p>
      </div>
      <div className="tools">
        <button type="button" className="hbtn primary" onClick={onAdd}><Icon name="plus" size={16} />Add GCs</button>
        {sheet
          ? <a className="hbtn" href={sheet} target="_blank" rel="noopener noreferrer" title="Open your Google Sheet to add a URL or another LGU"><Icon name="sheet" size={16} />Go to Sheet</a>
          : <button type="button" className="hbtn" onClick={onSheetSetup} title="Add your Google Sheet link"><Icon name="sheet" size={16} />Go to Sheet</button>}
        {act
          ? <button type="button" className={'chip ' + chip.cls} onClick={act}><i />{chip.text}</button>
          : <span className={'chip ' + chip.cls} role="status"><i />{chip.text}</span>}
        <button type="button" className="hbtn" onClick={onSetup} title="Check what eBlast needs"><Icon name="check" size={16} />Setup {setup.doneCount}/{setup.total}</button>
        <button type="button" className="hbtn" onClick={onGuide}><Icon name="help" size={16} />Guide</button>
        <div className="theme" role="group" aria-label="Theme">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => onTheme('light')}><Icon name="sun" size={16} />Light</button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => onTheme('dark')}><Icon name="moon" size={16} />Dark</button>
        </div>
      </div>
    </header>
  );
}
