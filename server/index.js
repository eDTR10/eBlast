// Blast's local server: the API the page talks to, and the built React page. Only reachable from this computer.
import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DEV, DEV_PORT, DIST, PORT, SPEEDS, loadConfig } from './config.js';
import { browserLabel, installedBrowsers, knownBrowser } from './browser.js';
import { readSheet } from './sheet.js';
import { state } from './state.js';
import { checkLogin, collectGcs, getNames, login, send } from './tasks.js';

const config = loadConfig();

// ---------- Who may call the API ----------
const hosts = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
if (DEV) { hosts.add(`localhost:${DEV_PORT}`); hosts.add(`127.0.0.1:${DEV_PORT}`); }
const okOrigin = o => !!o && (hosts.has(o.replace(/^https?:\/\//, '')) || config.allowedOrigins.includes(o));
const okLink = s => { try { const u = new URL(s); return u.protocol === 'https:' && /(^|\.)(facebook\.com|messenger\.com|m\.me)$/.test(u.hostname) && u.pathname.length > 1; } catch { return false; } };

// ---------- Files to attach ----------
// Kept in a temporary folder only until the run that uses them ends.
const UPLOADS = path.join(os.tmpdir(), 'eblast-uploads');
const MAX_FILE = 25 * 1024 * 1024; // Messenger's limit per file
const MAX_FILES = 10;
const uploads = new Map(); // id -> file path
fs.rmSync(UPLOADS, { recursive: true, force: true });
const safeName = s => (path.basename(String(s || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(-120)) || 'file';
const forget = ids => { for (const id of ids) { uploads.delete(id); fs.rm(path.join(UPLOADS, id), { recursive: true, force: true }, () => {}); } };
function saveUpload(req, name) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > MAX_FILE) return reject(new Error('Each file must be 25 MB or smaller.'));
    const id = crypto.randomBytes(12).toString('hex');
    const dir = path.join(UPLOADS, id);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, safeName(name));
    const out = fs.createWriteStream(file);
    let size = 0, failed = false;
    const fail = e => { if (failed) return; failed = true; out.destroy(); fs.rm(dir, { recursive: true, force: true }, () => {}); reject(e); };
    req.on('data', c => { size += c.length; if (size > MAX_FILE) { fail(new Error('Each file must be 25 MB or smaller.')); req.destroy(); } });
    req.on('error', fail);
    out.on('error', fail);
    out.on('finish', () => { if (failed) return; if (!size) return fail(new Error('The file is empty.')); uploads.set(id, file); resolve(id); });
    req.pipe(out);
  });
}

// ---------- Helpers ----------
const reply = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', c => { size += c.length; if (size > 1e6) { reject(new Error('Too large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const BUSY = { error: 'Busy. Wait until the current task in the browser finishes.' };

// ---------- API ----------
let lastSeen = Date.now(); // the last time the page talked to us
async function api(req, res, p) {
  lastSeen = Date.now();
  // Block other websites from using this server (they would send messages from your account).
  if (!hosts.has(req.headers.host)) return reply(res, 403, { error: 'Forbidden' });
  const origin = req.headers.origin;
  if (origin && !okOrigin(origin)) return reply(res, 403, { error: 'Forbidden' });
  if (req.method === 'POST' && !origin) return reply(res, 403, { error: 'Forbidden' });
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Eblast-Browser', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' });
      return res.end();
    }
  }
  // The page says which browser it is open in, so eBlast drives that same browser.
  const hint = knownBrowser(String(req.headers['x-eblast-browser'] || ''));
  if (hint) state.browser = hint;
  const post = req.method === 'POST';
  const body = async () => { try { return await readJson(req); } catch { return null; } };

  if (p === '/api/status' && req.method === 'GET') {
    return reply(res, 200, { busy: state.busy, auth: state.auth, job: state.job, names: state.names, collect: state.collect, sheetUrl: config.sheetUrl, browser: browserLabel(state.browserUsed || state.browser), browsers: installedBrowsers(), speed: config.speed, speeds: Object.keys(SPEEDS) });
  }
  // Reads the LGU sheet (shared "anyone with the link"). Done here because browsers cannot read Google Sheets directly.
  if (p === '/api/sheet' && post) {
    const b = await body();
    try { return reply(res, 200, { rows: await readSheet(String((b && b.url) || config.sheetUrl || '')) }); }
    catch (e) { return reply(res, 400, { error: e.message }); }
  }
  if (p === '/api/stop' && post) { state.stop = true; return reply(res, 200, { ok: true }); }

  // Opens a visible browser on Facebook's login page and waits for the person to log in.
  if (p === '/api/login' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    login();
    return reply(res, 200, { ok: true });
  }
  if (p === '/api/auth/check' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    checkLogin();
    return reply(res, 200, { ok: true });
  }
  if (p === '/api/collect' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    if (state.auth.state === 'required') return reply(res, 409, { error: 'Log in to Facebook first.', login: true });
    collectGcs();
    return reply(res, 200, { ok: true });
  }
  if (p === '/api/names' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    const b = await body();
    const items = b && Array.isArray(b.items) ? b.items : [];
    if (!items.length || items.length > 300 || items.some(it => !it || typeof it.id !== 'string' || !okLink(it.link))) return reply(res, 400, { error: 'A GC link is not valid.' });
    if (state.auth.state === 'required') return reply(res, 409, { error: 'Log in to Facebook first.', login: true });
    getNames(items.map(({ id, link }) => ({ id, link })));
    return reply(res, 200, { ok: true });
  }
  if (p === '/api/upload' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    if (uploads.size >= 50) forget([...uploads.keys()]);
    try { return reply(res, 200, { id: await saveUpload(req, new URL(req.url, 'http://x').searchParams.get('name')) }); }
    catch (e) { return reply(res, 400, { error: e.message }); }
  }
  if (p === '/api/send' && post) {
    if (state.busy) return reply(res, 409, BUSY);
    // Without a Facebook login there is nothing to send with: tell the page to ask the person to log in.
    if (state.auth.state === 'required') return reply(res, 409, { error: 'Log in to Facebook first.', login: true });
    const b = await body();
    if (!b) return reply(res, 400, { error: 'Bad request.' });
    const items = Array.isArray(b.items) ? b.items : [];
    const ids = Array.isArray(b.files) ? b.files : [];
    if (!items.length || items.length > 300) return reply(res, 400, { error: 'No GCs to send to.' });
    if (ids.length > MAX_FILES || ids.some(id => !uploads.has(id))) return reply(res, 400, { error: 'A file is missing. Attach it again.' });
    for (const it of items) {
      if (!it || typeof it.id !== 'string' || !okLink(it.link) || typeof it.text !== 'string' || (!it.text.trim() && !ids.length) || it.text.length > 20000) return reply(res, 400, { error: 'A GC link or the message is not valid.' });
    }
    send(items.map(({ id, link, text }) => ({ id, link, text })), ids.map(id => uploads.get(id)), b.speed).finally(() => forget(ids));
    return reply(res, 200, { ok: true });
  }
  reply(res, 404, { error: 'Not found' });
}

// ---------- The page ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2' };
function serve(res, p) {
  // Any file inside dist/, never outside it. Unknown paths get the page itself.
  let file = path.join(DIST, p === '/' ? 'index.html' : p);
  if (!file.startsWith(DIST + path.sep)) { res.writeHead(404).end('Not found'); return; }
  fs.readFile(file, (err, data) => {
    if (err) {
      if (path.extname(p)) { res.writeHead(404).end('Not found'); return; }
      file = path.join(DIST, 'index.html');
      return fs.readFile(file, (e2, d2) => {
        if (e2) { res.writeHead(503, { 'Content-Type': 'text/plain' }).end('eBlast has not been built yet. Run: npm run build'); return; }
        res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' }).end(d2);
      });
    }
    // Built files have hashed names, so they can be cached; index.html always reloads.
    const cache = p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store';
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  });
}

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p.startsWith('/api/')) { api(req, res, p).catch(() => reply(res, 500, { error: 'Server error.' })); return; }
  if (!hosts.has(req.headers.host)) { res.writeHead(403).end('Forbidden'); return; }
  serve(res, p);
}).on('error', e => {
  // Already running (for example started by auto-start): nothing more to do.
  if (e.code === 'EADDRINUSE') { console.log(`eBlast is already running at http://localhost:${PORT}`); process.exit(0); }
  throw e;
}).listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`eBlast running at ${url}  (Ctrl+C to stop)`);
  if (config.allowedOrigins.length) console.log('Also usable from: ' + config.allowedOrigins.join(', '));
  // Started by the page's launcher: quit a few minutes after the page is closed (never in the middle of a task).
  if (process.env.EBLAST_IDLE_EXIT) {
    const limit = (Number(process.env.EBLAST_IDLE_MINUTES) || 5) * 60000;
    setInterval(() => { if (!state.busy && Date.now() - lastSeen > limit) { console.log('The page was closed, so eBlast is stopping.'); process.exit(0); } }, 15000);
  }
  // Quick, invisible check so the page can say right away whether Facebook is logged in.
  checkLogin();
  if (process.env.NO_OPEN || DEV) return;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
  exec(cmd, () => {});
});
