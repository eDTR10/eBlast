// Lets the eBlast web page start this app on demand (no always-on background process).
//   npm run launcher:on   registers the eblast:// link (Windows registry / a small Mac launcher app) and starts eBlast now
//   npm run launcher:off  removes it and stops eBlast
// The app quits by itself a few minutes after the page is closed (EBLAST_IDLE_EXIT).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;
const mode = process.argv[2];
const win = process.platform === 'win32', mac = process.platform === 'darwin';
if (!win && !mac) { console.log('The launcher is only set up for Windows and macOS.'); process.exit(1); }

const logDir = process.env.EBLAST_LOG_DIR || (win ? path.join(process.env.LOCALAPPDATA || root, 'eblast') : path.join(os.homedir(), 'Library', 'Logs', 'eBlast'));
const log = path.join(logDir, 'server.log');
// A private copy of Node named "eBlast", so Task Manager / Activity Monitor show "eBlast" instead of "Node.js JavaScript Runtime".
// On Windows the copy's built-in description is changed too (that is what the Processes tab shows). Falls back to plain node.
const exeDir = win ? logDir : path.join(os.homedir(), 'Library', 'Application Support', 'eBlast');
const exePath = path.join(exeDir, win ? 'eBlast.exe' : 'eBlast');
async function runtime() {
  try {
    fs.mkdirSync(exeDir, { recursive: true });
    if (running()) stop(true); // a running copy cannot be overwritten
    fs.copyFileSync(process.execPath, exePath);
    if (!win) fs.chmodSync(exePath, 0o755);
    if (win) {
      try {
        const { rcedit } = await import('rcedit');
        await rcedit(exePath, { 'version-string': { FileDescription: 'eBlast', ProductName: 'eBlast', InternalName: 'eBlast', OriginalFilename: 'eBlast.exe', CompanyName: 'eBlast', LegalCopyright: '' } });
      } catch { /* the name in the Details tab still works */ }
    }
    execFileSync(exePath, ['-v'], { stdio: 'ignore' }); // make sure the copy runs; if not, use node itself
    return exePath;
  } catch { fs.rmSync(exePath, { force: true }); return process.execPath; }
}
const ENV = { NO_OPEN: '1', EBLAST_IDLE_EXIT: '1', PORT: String(port) };

function running() {
  try {
    if (win) {
      const line = execSync('netstat -ano -p TCP', { encoding: 'utf8' }).split(/\r?\n/)
        .find(l => new RegExp(`(127\\.0\\.0\\.1|0\\.0\\.0\\.0):${port}\\s+\\S+\\s+LISTENING`).test(l));
      if (!line) return null;
      const pid = line.trim().split(/\s+/).pop();
      return /(node|eBlast)\.exe/i.test(execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: 'utf8' })) ? pid : null;
    }
    return execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' }).trim().split('\n')[0] || null;
  } catch { return null; }
}
const stop = quiet => {
  const pid = running();
  if (!pid) return;
  try { win ? execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' }) : process.kill(Number(pid)); if (!quiet) console.log('Stopped eBlast.'); }
  catch { console.log('Could not stop eBlast. Close the node process in Task Manager / Activity Monitor.'); }
};

// ---------- Windows ----------
const vbs = path.join(logDir, 'launch.vbs');
const cmdFile = path.join(logDir, 'launch.cmd');
const q = s => s.replace(/"/g, '""');
const startup = win ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup') : '';
const KEY = 'HKCU\\Software\\Classes\\eblast';

function winOn(exe) {
  fs.mkdirSync(logDir, { recursive: true });
  // A .cmd file avoids nested quoting; the .vbs only runs it without a window.
  fs.writeFileSync(cmdFile, ['@echo off', `cd /d "${root}"`, 'set NO_OPEN=1', 'set EBLAST_IDLE_EXIT=1', `set PORT=${port}`, `"${exe}" server/index.js >> "${log}" 2>&1`, ''].join('\r\n'));
  fs.writeFileSync(vbs, ['\' Starts eBlast hidden. Run by the eblast:// link. Made by: npm run launcher:on', 'CreateObject("WScript.Shell").Run "' + q('"' + cmdFile + '"') + '", 0, False', ''].join('\r\n'));
  const reg = (...a) => execFileSync('reg', ['add', ...a, '/f'], { stdio: 'ignore' });
  reg(KEY, '/ve', '/d', 'URL:eBlast Launcher');
  reg(KEY, '/v', 'URL Protocol', '/d', '');
  reg(KEY + '\\shell\\open\\command', '/ve', '/d', `wscript.exe //B //Nologo "${vbs}"`);
  for (const f of ['eBlast.vbs', 'Blast.vbs']) fs.rmSync(path.join(startup, f), { force: true }); // old "always on" versions
  if (!running()) spawn('wscript.exe', ['//B', '//Nologo', vbs], { detached: true, stdio: 'ignore' }).unref();
}
function winOff() {
  try { execFileSync('reg', ['delete', KEY, '/f'], { stdio: 'ignore' }); } catch { /* not registered */ }
  fs.rmSync(vbs, { force: true });
  fs.rmSync(cmdFile, { force: true });
  for (const f of ['eBlast.vbs', 'Blast.vbs']) fs.rmSync(path.join(startup, f), { force: true });
}

// ---------- macOS: a tiny app that owns the eblast:// link ----------
const APP = path.join(os.homedir(), 'Applications', 'eBlast Launcher.app');
const OLD_PLIST = path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.eblast.app.plist');
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

function macOn(exe) {
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(path.dirname(APP), { recursive: true });
  const sh = `cd '${root}' && NO_OPEN=1 EBLAST_IDLE_EXIT=1 PORT=${port} nohup '${exe}' server/index.js >> '${log}' 2>&1 &`;
  const esc = s => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  fs.rmSync(APP, { recursive: true, force: true });
  execFileSync('osacompile', ['-o', APP,
    '-e', 'on open location theURL', '-e', `do shell script "${esc(sh)}"`, '-e', 'end open location',
    '-e', 'on run', '-e', `do shell script "${esc(sh)}"`, '-e', 'end run']);
  const plist = path.join(APP, 'Contents', 'Info.plist');
  const pb = c => { try { execFileSync('/usr/libexec/PlistBuddy', ['-c', c, plist], { stdio: 'ignore' }); } catch { /* already set */ } };
  pb('Add :LSUIElement bool true'); // no Dock icon
  pb('Add :CFBundleURLTypes array');
  pb('Add :CFBundleURLTypes:0 dict');
  pb('Add :CFBundleURLTypes:0:CFBundleURLName string eBlast Launcher');
  pb('Add :CFBundleURLTypes:0:CFBundleURLSchemes array');
  pb('Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string eblast');
  try { execFileSync(LSREGISTER, ['-f', APP], { stdio: 'ignore' }); } catch { /* the first launch registers it too */ }
  try { execSync(`launchctl unload "${OLD_PLIST}"`, { stdio: 'ignore' }); fs.rmSync(OLD_PLIST, { force: true }); } catch { /* none */ }
  if (!running()) spawn('open', ['-g', APP], { detached: true, stdio: 'ignore' }).unref();
}
function macOff() { fs.rmSync(APP, { recursive: true, force: true }); }

if (mode === 'on') {
  const exe = await runtime();
  win ? winOn(exe) : macOn(exe);
  if (exe !== process.execPath) console.log('It shows up as "' + (win ? 'eBlast' : 'eBlast') + '" in ' + (win ? 'Task Manager' : 'Activity Monitor') + '.');
  console.log('Done. eBlast now starts by itself when you open the eBlast page, and closes a few minutes after you leave it.');
  console.log('Log file: ' + log);
} else if (mode === 'off') {
  win ? winOff() : macOff();
  stop();
  fs.rmSync(exePath, { force: true });
  console.log('The eBlast launcher is removed.');
} else console.log('Use: npm run launcher:on  or  npm run launcher:off');
