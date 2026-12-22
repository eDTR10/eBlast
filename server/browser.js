// Opens Edge (or Chrome) with its own saved profile and tells whether Facebook is logged in.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { loadConfig } from './config.js';
import { short, sleep } from './state.js';

export const BOX = '[aria-label="Message"][contenteditable="true"], div[role="textbox"][contenteditable="true"]';
export const LOGIN_FORM = 'input[name="email"], input[name="pass"]';

// Thrown when Facebook asks for a login. The task stops and the page tells the person to log in.
export class LoginRequired extends Error {
  constructor() {
    super('Facebook is not logged in. Log in first, then try again.');
    this.name = 'LoginRequired';
  }
}

// headless: true is only for quick checks (reading cookies); real work uses a visible window.
export async function launch({ headless = false, blockMedia = false } = {}) {
  const cfg = loadConfig();
  fs.mkdirSync(cfg.profileDir, { recursive: true });
  let last;
  for (const channel of ['msedge', 'chrome']) {
    try {
      const ctx = await chromium.launchPersistentContext(cfg.profileDir, { channel, headless, viewport: headless ? { width: 1200, height: 800 } : null });
      if (blockMedia && cfg.blockMedia) {
        // Pictures, video and fonts are not needed to type and send, and loading them is most of the wait.
        await ctx.route('**/*', route => (['image', 'media', 'font'].includes(route.request().resourceType()) ? route.abort() : route.continue()));
      }
      return ctx;
    } catch (e) { last = e; }
  }
  throw new Error('Could not open Edge or Chrome. Close any window eBlast opened before and try again. (' + short(last) + ')');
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
