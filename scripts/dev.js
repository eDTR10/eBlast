// npm run dev: starts the eBlast server (restarts when you edit it) and the Vite page, then opens the page.
import { exec, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const devPort = Number(process.env.BLAST_DEV_PORT) || 5173;
const env = { ...process.env, BLAST_DEV: '1', BLAST_DEV_PORT: String(devPort), NO_OPEN: '1' };
const run = args => spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' });

const server = run(['--watch', '--watch-path=server', '--watch-path=config.json', 'server/index.js']);
const vite = run([path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')]);

const stop = () => { server.kill(); vite.kill(); };
process.on('SIGINT', () => { stop(); process.exit(0); });
process.on('SIGTERM', () => { stop(); process.exit(0); });
server.on('exit', c => { if (c) { vite.kill(); process.exit(c); } });
vite.on('exit', c => { server.kill(); process.exit(c || 0); });

const url = `http://localhost:${devPort}`;
setTimeout(() => {
  if (process.env.NO_BROWSER) return;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`, () => {});
}, 1500);
