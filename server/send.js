// Sends one message (and files) to one Messenger GC in an open browser page.
import fs from 'node:fs';
import path from 'node:path';
import { BOX, openThread } from './browser.js';
import { sleep } from './state.js';

async function clear(page, box) {
  await box.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await sleep(120);
}

// Compares the message box with the announcement.
// 'exact': same text and line breaks. 'loose': same letters, but emoji or spacing shown differently. null: different.
const norm = s => s.replace(/\r/g, '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n+/g, '\n').trim();
const bare = s => s.replace(/[\s​-‍️]/g, '').replace(/\p{Extended_Pictographic}/gu, '');
async function same(box, text) {
  const got = await box.innerText().catch(() => '');
  if (norm(got) === norm(text)) return 'exact';
  if (bare(got) && bare(got) === bare(text)) return 'loose';
  return null;
}
// Same, but every line break and blank line must match too (only trailing spaces are ignored).
const strictNorm = s => s.replace(/\r/g, '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').trim();
// Polls until the box matches the text exactly, line breaks included (or the time runs out).
// Returns 'strict', 'exact' (same text, line breaks collapsed), 'loose' or null.
async function settle(box, text, ms) {
  const end = Date.now() + ms;
  let check = null;
  do {
    await sleep(100);
    const got = await box.innerText().catch(() => '');
    if (strictNorm(got) === strictNorm(text)) return 'strict';
    check = await same(box, text);
  } while (Date.now() < end);
  return check;
}

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.heic': 'image/heic', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.pdf': 'application/pdf', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.ppt': 'application/vnd.ms-powerpoint', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.txt': 'text/plain', '.zip': 'application/zip' };

const mb = files => files.reduce((n, f) => { try { return n + fs.statSync(f).size; } catch { return n; } }, 0) / 1e6;
// Give the files time to upload before sending.
const uploadWait = files => sleep(Math.min(1500 + mb(files) * 1000, 60000));

// A snapshot to tell whether an attachment appeared: picture previews, file names shown on the page,
// and how many elements the area around the message box has (an attachment preview adds some).
const snap = (box, names) => box.evaluate((el, names) => {
  const pics = document.querySelectorAll('img[src^="blob:"], video[src^="blob:"], [style*="blob:"]').length;
  const text = document.body.innerText;
  let named = 0;
  for (const nm of names) {
    const stem = nm.replace(/\.[^.]+$/, '');
    named += text.split(nm).length - 1;
    named += document.querySelectorAll(`[aria-label*="${CSS.escape(stem)}"], [title*="${CSS.escape(stem)}"]`).length;
  }
  let area = el;
  for (let i = 0; i < 6 && area.parentElement; i++) area = area.parentElement;
  return { pics, named, area: area.querySelectorAll('*').length };
}, names).catch(() => ({ pics: 0, named: 0, area: 0 }));

// Attaches the files. Tries, in order: paste into the message box (like Ctrl+V), drop on it (like drag and drop),
// then Messenger's attach button or file field. Each way is checked: a preview must appear, or nothing is sent.
async function attach(page, box, files) {
  if (!files.length) return;
  const names = files.map(f => path.basename(f));
  let base;
  const mark = async () => { base = await snap(box, names); };
  // True as soon as anything shows the files were taken. Waits up to 8 seconds.
  const enough = async () => {
    for (let i = 0; i < 32; i++) {
      await sleep(250);
      const s = await snap(box, names);
      if (s.pics > base.pics || s.named > base.named || s.area - base.area >= 3) { await sleep(600); return true; }
    }
    return false;
  };
  const data = files.map(f => ({ name: path.basename(f), type: MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', b64: fs.readFileSync(f).toString('base64') }));
  const give = how => box.evaluate((el, { data, how }) => {
    const dt = new DataTransfer();
    for (const d of data) {
      const bin = atob(d.b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      dt.items.add(new File([bytes], d.name, { type: d.type }));
    }
    if (how === 'paste') {
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } else {
      for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
  }, { data, how });

  // 1. Paste, like Ctrl+V.
  await box.click();
  await mark();
  await give('paste');
  if (await enough()) return uploadWait(files);
  // 2. Drag and drop. Only tried when the paste changed nothing, so files are never added twice.
  await mark();
  await give('drop');
  if (await enough()) return uploadWait(files);
  // 3. The attach button (it may be under a "more" button) or a file field.
  const put = async target => {
    try { await target(files); }
    catch (e) {
      if (!/single file|multiple/i.test(String(e && e.message))) throw e;
      for (const f of files) await target([f]);
    }
  };
  const ATTACH = '[aria-label*="ttach" i], [aria-label*="file" i], [aria-label*="photo" i]';
  for (const more of [null, '[aria-label*="more actions" i], [aria-label*="more options" i]']) {
    if (more) { const m = page.locator(more).first(); if (!(await m.count())) continue; await m.click().catch(() => {}); await sleep(600); }
    const btn = page.locator(ATTACH).filter({ hasNot: page.locator('input') }).first();
    if (await btn.count()) {
      try {
        await mark();
        await put(async list => {
          const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), btn.click()]);
          await chooser.setFiles(list);
        });
        if (await enough()) return uploadWait(files);
      } catch { /* try the next way */ }
    }
    const input = page.locator('input[type="file"]').first();
    if (await input.count()) {
      try { await mark(); await put(list => input.setInputFiles(list)); if (await enough()) return uploadWait(files); } catch { /* try the next way */ }
    }
  }
  // Nothing worked: report the buttons near the message box, to help fix this.
  const labels = await page.evaluate(() => [...new Set([...document.querySelectorAll('[role="main"] [aria-label], [role="main"] [role="button"]')]
    .map(e => e.getAttribute('aria-label')).filter(Boolean))].slice(-15).join(' | ')).catch(() => '');
  await clear(page, box).catch(() => {});
  throw new Error('Could not attach the files in this GC, so nothing was sent. Buttons seen: ' + (labels || 'none'));
}

// Puts the message in the box exactly as written, and checks it. Never sends text that differs.
async function putText(page, box, text) {
  await box.evaluate((el, t) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  let check = await settle(box, text, 1500);
  if (check !== 'strict') {
    // Paste did not keep the text and line breaks exactly: type it instead.
    // Shift+Enter makes a new line (blank lines too); Enter alone would send.
    await clear(page, box);
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (i) await page.keyboard.press('Shift+Enter');
      if (lines[i]) await page.keyboard.insertText(lines[i]);
    }
    check = await settle(box, text, 1500);
  }
  if (!check) {
    await clear(page, box);
    throw new Error('The message in Messenger did not match your announcement, so it was not sent.');
  }
}

// Opens the GC, fills the box, presses Enter and waits until Messenger has taken the message.
export async function sendOne(page, link, text, files = []) {
  // Throws LoginRequired when Facebook shows the login page, NotInGroup when Messenger says the GC is not available.
  if (!(await openThread(page, link))) throw new Error('Could not find the message box. Your Facebook account may not be in this GC, or the link may be wrong.');
  const box = page.locator(BOX).first();
  await box.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {
    throw new Error('Could not find the message box. Your Facebook account may not be in this GC, or the link may be wrong.');
  });
  await box.click();
  await clear(page, box);
  if (text.trim()) await putText(page, box, text);
  if (files.length) {
    await attach(page, box, files);
    // Check again that attaching did not change the message.
    if (text.trim() && !(await same(box, text))) {
      throw new Error('The message changed after attaching the files, so it was not sent.');
    }
  }
  await box.click();
  await page.keyboard.press('Enter');
  // Wait only as long as needed: the box empties as soon as Messenger takes the message.
  const end = Date.now() + 8000 + Math.min(mb(files) * 1500, 30000);
  while (Date.now() < end) {
    await sleep(150);
    if (!(await box.innerText().catch(() => '')).trim()) break;
  }
  if ((await box.innerText().catch(() => '')).trim()) throw new Error('The message is still in the box, so it may not have been sent.');
  await sleep(files.length ? Math.min(mb(files) * 800, 20000) : 500);
}
