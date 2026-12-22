// Opens Edge (or Chrome) with its own saved profile and tells whether Facebook is logged in.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { loadConfig } from './config.js';
import { short, sleep, state } from './state.js';

export const BOX = '[aria-label="Message"][contenteditable="true"], div[role="textbox"][contenteditable="true"]';
export const LOGIN_FORM = 'input[name="email"], input[name="pass"]';

// Thrown when Facebook asks for a login. The task stops and the page tells the person to log in.
export class LoginRequired extends Error {
  constructor() {
    super('Facebook is not logged in. Log in first, then try again.');
    this.name = 'LoginRequired';
  }
}

// The browser the person opened eBlast in (sent by the page). Chromium browsers can be driven; Firefox/Safari cannot.
const home = process.env.LOCALAPPDATA || '', pf = process.env.ProgramFiles || 'C:/Program Files', pf86 = process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
const win = (...parts) => [pf, pf86, home].map(b => b + '/' + parts.join('/'));
const KNOWN = {
  edge: { label: 'Edge', channel: 'msedge' },
  chrome: { label: 'Chrome', channel: 'chrome' },
  brave: { label: 'Brave', paths: [...win('BraveSoftware/Brave-Browser/Application/brave.exe'), '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/brave-browser', '/usr/bin/brave'] },
  vivaldi: { label: 'Vivaldi', paths: [...win('Vivaldi/Application/vivaldi.exe'), '/Applications/Vivaldi.app/Contents/MacOS/Vivaldi', '/usr/bin/vivaldi'] },
  opera: { label: 'Opera', paths: [...win('Opera/opera.exe', 'Programs/Opera/opera.exe'), '/Applications/Opera.app/Contents/MacOS/Opera', '/usr/bin/opera'] },
};
// Which of the supported browsers are installed (shown in the page's setup checklist). Cached for a minute.
const APP_PATHS = {
  edge: [...win('Microsoft/Edge/Application/msedge.exe'), '/Applications/Microsoft Edge.app', '/usr/bin/microsoft-edge'],
  chrome: [...win('Google/Chrome/Application/chrome.exe'), '/Applications/Google Chrome.app', '/usr/bin/google-chrome'],
};
let seen = { at: 0, list: [] };
export function installedBrowsers() {
  if (Date.now() - seen.at < 60000) return seen.list;
  const list = Object.entries(KNOWN).filter(([id, k]) => (k.channel ? APP_PATHS[id] : k.paths).some(x => fs.existsSync(x)) || (!k.channel && fs.existsSync(k.paths.find(x => x.endsWith('.app')) || ''))).map(([, k]) => k.label);
  seen = { at: Date.now(), list };
  return list;
}
export const browserLabel = id => KNOWN[id]?.label || '';
export const knownBrowser = id => (KNOWN[id] ? id : '');

// headless: true is only for quick checks (reading cookies); real work uses a visible window.
// Tries the person's own browser first, then Edge, then Chrome. Each browser keeps its own saved Facebook login.
export async function launch({ headless = false, blockMedia = false } = {}) {
  const cfg = loadConfig();
  const pref = knownBrowser(state.browser);
  const order = [...new Set([pref, 'edge', 'chrome'].filter(Boolean))];
  let last;
  for (const id of order) {
    const k = KNOWN[id];
    const exe = k.channel ? null : k.paths.find(x => fs.existsSync(x));
    if (!k.channel && !exe) { last = new Error(k.label + ' was not found'); continue; }
    const dir = id === 'edge' ? cfg.profileDir : cfg.profileDir + '-' + id; // Edge keeps the original profile so existing logins survive
    fs.mkdirSync(dir, { recursive: true });
    try {
      const ctx = await chromium.launchPersistentContext(dir, { ...(k.channel ? { channel: k.channel } : { executablePath: exe }), headless, viewport: headless ? { width: 1200, height: 800 } : null });
      state.browserUsed = id;
      if (blockMedia && cfg.blockMedia) {
        // Pictures, video and fonts are not needed to type and send, and loading them is most of the wait.
        await ctx.route('**/*', route => (['image', 'media', 'font'].includes(route.request().resourceType()) ? route.abort() : route.continue()));
      }
      return ctx;
    } catch (e) { last = e; }
  }
  throw new Error('Could not open ' + (pref ? KNOWN[pref].label + ', Edge or Chrome' : 'Edge or Chrome') + '. Close any window eBlast opened before and try again. (' + short(last) + ')');
}

// Fast check, no page needed: Facebook keeps a c_user and xs cookie while logged in.
export async function hasSession(ctx) {
  const cookies = await ctx.cookies('https://www.facebook.com').catch(() => []);
  return cookies.some(c => c.name === 'c_user') && cookies.some(c => c.name === 'xs');
}

export const onLoginPage = async page =>
  /\/login|\/checkpoint|\/recover/.test(page.url()) || (await page.locator(LOGIN_FORM).count().catch(() => 0)) > 0;

// Thrown when Messenger shows a "not available" page: the account is not in the GC, or the link is wrong.
export class NotInGroup extends Error {
  constructor() {
    super('Not in this GC: your Facebook account is not a member of this group chat (or the link is wrong), so the GC could not be found. Add the account to the GC, then Resend.');
    this.name = 'NotInGroup';
  }
}

// Phrases Facebook/Messenger shows when a conversation cannot be opened by this account.
const GONE = "isn.t available|is not available|no longer available|can.t be found|cannot be found|link (you followed )?may be broken|can.t reply to this conversation|no longer (a )?(member|part of|in) (this|the)|you.re not (a member|in this)";

// Opens a Messenger link and waits for the message box. Returns true when the box is there.
// Throws LoginRequired when Facebook shows the login page, and NotInGroup when Messenger says the GC is not available
// (checked after a short grace period, so a slow page is not mistaken for a missing GC).
export async function openThread(page, link) {
  // messenger.com/t/<id> keeps a separate login; the same chat opens on facebook.com with the saved login.
  link = link.replace(/^https:\/\/(www\.)?messenger\.com\/t\/(\d+)\/?$/, 'https://www.facebook.com/messages/t/$2');
  await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const start = Date.now();
  let found = '';
  while (Date.now() - start < 45000) {
    found = await page.evaluate(({ box, login, gone, check }) => {
      if (document.querySelector(box)) return 'box';
      if (document.querySelector(login)) return 'login';
      if (check && new RegExp(gone, 'i').test((document.body && document.body.innerText || '').slice(0, 5000))) return 'gone';
      return '';
    }, { box: BOX, login: LOGIN_FORM, gone: GONE, check: Date.now() - start > 5000 }).catch(() => '');
    if (found) break;
    await sleep(400);
  }
  if (found !== 'box' && (found === 'login' || (await onLoginPage(page)))) throw new LoginRequired();
  if (found === 'gone') throw new NotInGroup();
  return found === 'box';
}
