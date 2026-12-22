// Copies text. The old way works inside a click; the clipboard API is the fallback.
export function copyText(text) {
  const old = () => {
    const a = document.createElement('textarea');
    a.value = text;
    a.style.cssText = 'position:fixed;opacity:0';
    document.body.append(a);
    a.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* try the clipboard API */ }
    a.remove();
    return ok;
  };
  if (old()) return Promise.resolve(true);
  try { return navigator.clipboard.writeText(text).then(() => true, () => false); }
  catch { return Promise.resolve(false); }
}
