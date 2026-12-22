// The things eBlast can do in the browser: send, read GC names, collect GCs, log in, check the login.
import { BOX, LoginRequired, hasSession, launch, onLoginPage, openThread } from './browser.js';
import { SPEEDS, loadConfig } from './config.js';
import { sendOne } from './send.js';
import { begin, finish, pause, short, sleep, state } from './state.js';

const { auth, job, names, collect } = state;
const firstPage = async ctx => ctx.pages()[0] || ctx.newPage();

// ---------- Send ----------
// items: [{ id, link, text }]; files: paths to attach in every GC; speed: careful | balanced | fast.
export async function send(items, files = [], speed) {
  if (!begin('send')) return false;
  const gap = SPEEDS[speed] || SPEEDS[loadConfig().speed];
  Object.assign(job, { running: true, phase: 'starting', note: 'Opening the browser…', results: {} });
  for (const it of items) job.results[it.id] = { state: 'waiting' };
  let ctx, loginNeeded = false;
  try {
    ctx = await launch({ blockMedia: true });
    // Checked before anything is typed: no Facebook login means we go back to the page right away.
    if (!(await hasSession(ctx))) throw new LoginRequired();
    const page = await firstPage(ctx);
    job.phase = 'sending';
    job.note = '';
    for (let i = 0; i < items.length && !state.stop; i++) {
      const it = items[i];
      job.results[it.id] = { state: 'sending' };
      try {
        await sendOne(page, it.link, it.text, files);
        job.results[it.id] = { state: 'sent', at: Date.now() };
        auth.state = 'ok';
      } catch (e) {
        if (e instanceof LoginRequired) throw e;
        job.results[it.id] = { state: 'failed', error: short(e) };
      }
      if (i < items.length - 1) await pause(gap[0] + Math.random() * (gap[1] - gap[0]));
    }
    job.phase = 'done';
  } catch (e) {
    if (e instanceof LoginRequired) {
      loginNeeded = true;
      auth.state = 'required';
      auth.note = e.message;
      job.phase = 'login-required';
      job.note = e.message;
    } else {
      job.phase = 'done';
      job.note = short(e);
    }
  } finally {
    for (const r of Object.values(job.results)) {
      if (r.state === 'waiting' || r.state === 'sending') {
        r.state = loginNeeded ? 'skipped' : 'failed';
        r.error = loginNeeded ? 'Not sent: log in to Facebook first.' : state.stop ? 'Stopped before sending.' : 'Not sent.';
      }
    }
    if (ctx) await ctx.close().catch(() => {});
    if (state.stop && !job.note) job.note = 'Stopped.';
    job.running = false;
    finish();
  }
  return true;
}

// ---------- Read GC names ----------
async function readName(page, link) {
  if (!(await openThread(page, link))) return '';
  for (let i = 0; i < 10; i++) {
    const n = await page.evaluate(() => {
      const clean = s => (s || '').replace(/\s+/g, ' ').trim();
      for (const el of document.querySelectorAll('[aria-label]')) {
        const m = el.getAttribute('aria-label').match(/^Conversation (?:titled|with) (.+)$/i);
        if (m) return clean(m[1]);
      }
      const t = clean(document.title.replace(/^\(\d+\)\s*/, '').split(' | ')[0]);
      if (t && !/^(messenger|facebook|chats?|messages?)$/i.test(t)) return t;
      const h = document.querySelector('[role="main"] h1, [role="main"] h2');
      return h ? clean(h.innerText) : '';
    }).catch(() => '');
    if (n) return n.slice(0, 100);
    await sleep(500);
  }
  return '';
}

// items: [{ id, link }]
export async function getNames(items) {
  if (!begin('names')) return false;
  Object.assign(names, { running: true, note: 'Opening the browser…', results: {} });
  for (const it of items) names.results[it.id] = { state: 'waiting' };
  let ctx, loginNeeded = false;
  try {
    ctx = await launch({ blockMedia: true });
    if (!(await hasSession(ctx))) throw new LoginRequired();
    const page = await firstPage(ctx);
    names.note = '';
    for (const it of items) {
      if (state.stop) break;
      names.results[it.id] = { state: 'working' };
      try {
        const n = await readName(page, it.link);
        names.results[it.id] = n ? { state: 'done', name: n } : { state: 'failed', error: 'Could not find the GC name. Type it yourself.' };
      } catch (e) {
        if (e instanceof LoginRequired) throw e;
        names.results[it.id] = { state: 'failed', error: short(e) };
      }
      await sleep(600);
    }
  } catch (e) {
    if (e instanceof LoginRequired) { loginNeeded = true; auth.state = 'required'; auth.note = e.message; }
    names.note = short(e);
  } finally {
    for (const r of Object.values(names.results)) if (r.state === 'waiting' || r.state === 'working') { r.state = 'failed'; r.error = loginNeeded ? 'Log in to Facebook first.' : 'Not checked.'; }
    if (ctx) await ctx.close().catch(() => {});
    names.running = false;
    finish();
  }
  return true;
}

// ---------- Collect GCs ----------
// Opens Messenger's chat list, scrolls it to the end and reads every conversation link and name.
const ROW = 'a[href*="/t/"]';
const grab = () => {
  const found = [];
  for (const a of document.querySelectorAll('a[href*="/t/"]')) {
    let u;
    try { u = new URL(a.href); } catch { continue; }
    if (!/(^|\.)(facebook\.com|messenger\.com)$/.test(u.hostname)) continue;
    if (!/^\/(messages\/)?(e2ee\/)?t\/[^/]+/.test(u.pathname)) continue;
    const lines = (a.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
    const name = (lines.find(l => !/^(unread|active now|you:|sent |·)/i.test(l)) || '').slice(0, 100);
    found.push({ name, link: u.origin + u.pathname });
  }
  return found;
};
const scrollList = () => {
  const a = document.querySelector('a[href*="/t/"]');
  let el = a && a.parentElement;
  while (el) {
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 20) { el.scrollTop = el.scrollHeight; return true; }
    el = el.parentElement;
  }
  return false;
};

export async function collectGcs() {
  if (!begin('collect')) return false;
  Object.assign(collect, { running: true, note: 'Opening the browser…', found: [] });
  let ctx;
  try {
    ctx = await launch({ blockMedia: true });
    if (!(await hasSession(ctx))) throw new LoginRequired();
    const page = await firstPage(ctx);
    collect.note = 'Opening your chats…';
    await page.goto('https://www.facebook.com/messages/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector(`${ROW}, ${BOX}, input[name="email"]`, { timeout: 45000 }).catch(() => {});
    if (await onLoginPage(page)) throw new LoginRequired();
    const seen = new Map();
    let still = 0;
    const deadline = Date.now() + 120000;
    while (still < 5 && Date.now() < deadline && !state.stop) {
      const before = seen.size;
      for (const g of await page.evaluate(grab).catch(() => [])) {
        const old = seen.get(g.link);
        if (!old || (!old.name && g.name)) seen.set(g.link, g);
      }
      collect.found = [...seen.values()];
      collect.note = `Found ${seen.size} chat${seen.size === 1 ? '' : 's'}…`;
      await page.evaluate(scrollList).catch(() => {});
      await sleep(700);
      still = seen.size === before ? still + 1 : 0;
    }
    collect.note = seen.size ? `Found ${seen.size} chat${seen.size === 1 ? '' : 's'}.` : 'No chats found. Open facebook.com/messages in the eBlast browser and check it shows your chats.';
    auth.state = 'ok';
  } catch (e) {
    if (e instanceof LoginRequired) { auth.state = 'required'; auth.note = e.message; }
    collect.note = short(e);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    collect.running = false;
    finish();
  }
  return true;
}

// ---------- Log in ----------
// Opens Facebook's login page in a visible window and waits (up to 10 minutes) until the person is in.
export async function login() {
  if (!begin('login')) return false;
  Object.assign(auth, { state: 'logging-in', note: 'Log in to Facebook in the browser window that opened. eBlast continues by itself afterwards.' });
  let ctx, closed = false;
  try {
    ctx = await launch();
    ctx.on('close', () => { closed = true; });
    const page = await firstPage(ctx);
    await page.goto('https://www.facebook.com/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
    const end = Date.now() + 10 * 60 * 1000;
    let ok = false;
    while (Date.now() < end && !state.stop && !closed) {
      if ((await hasSession(ctx)) && !(await onLoginPage(page).catch(() => true))) { ok = true; break; }
      await sleep(1200);
    }
    if (ok) {
      await sleep(1500); // let the browser save the cookies
      Object.assign(auth, { state: 'ok', note: '' });
    } else {
      Object.assign(auth, { state: 'required', note: closed ? 'The browser was closed before you logged in.' : state.stop ? 'Login cancelled.' : 'Not logged in after 10 minutes.' });
    }
  } catch (e) {
    Object.assign(auth, { state: 'required', note: short(e) });
  } finally {
    if (ctx && !closed) await ctx.close().catch(() => {});
    finish();
  }
  return true;
}

// ---------- Check the login (quick, no window) ----------
export async function checkLogin() {
  if (!begin('check')) return false;
  let ctx;
  try {
    ctx = await launch({ headless: true });
    const ok = await hasSession(ctx);
    Object.assign(auth, ok ? { state: 'ok', note: '' } : { state: 'required', note: '' });
  } catch (e) {
    Object.assign(auth, { state: 'unknown', note: short(e) });
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    finish();
  }
  return true;
}
