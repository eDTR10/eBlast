import Icon from './Icon.jsx';

// Shown when Facebook is not logged in. eBlast stops, comes back here and asks for a login first.
export default function LoginBanner({ auth, busy, onLogin, onCancel }) {
  if (auth.state === 'logging-in') {
    return (
      <div className="banner wait" role="status">
        <Icon name="lock" size={22} />
        <div className="b-text">
          <b>Log in to Facebook in the browser window that opened</b>
          <span>{auth.note || 'eBlast continues by itself once you are logged in. It keeps you logged in next time.'}</span>
        </div>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    );
  }
  return (
    <div className="banner warn" role="alert">
      <Icon name="lock" size={22} />
      <div className="b-text">
        <b>Log in to a Facebook account first</b>
        <span>{auth.note || 'eBlast needs a logged in Messenger account to send from.'} GCs not sent yet stay in your list.</span>
      </div>
      <button type="button" className="red" onClick={onLogin} disabled={!!busy}>Log in to Facebook</button>
    </div>
  );
}
