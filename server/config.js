// Paths, port and the optional config.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = path.join(ROOT, 'dist');
export const PORT = Number(process.env.PORT) || 3000;
// Set by `npm run dev`: the Vite page (port 5173) is allowed to call the API through its proxy.
export const DEV = process.env.BLAST_DEV === '1';
export const DEV_PORT = Number(process.env.BLAST_DEV_PORT) || 5173;

// Pause between GCs, in ms. Faster means a higher chance Facebook flags the account.
export const SPEEDS = {
  careful: [5000, 10000],
  balanced: [3000, 6000],
  fast: [1200, 2500],
};

const DEFAULTS = {
  allowedOrigins: [], // extra websites allowed to use the local app
  speed: 'balanced', // careful | balanced | fast
  sheetUrl: '', // Google Sheet with the LGU list (shared "anyone with the link")
  blockMedia: true, // skip loading pictures/fonts while sending (much faster pages)
  profileDir: path.join(os.homedir(), '.blast', 'browser-profile'),
};

export function loadConfig() {
  let user = {};
  try {
    user = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.log('config.json could not be read: ' + e.message);
  }
  // config.local.json is for this computer only (it is not committed): your sheet link, port tweaks, and so on.
  let local = {};
  try { local = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.local.json'), 'utf8')); } catch { /* optional */ }
  const cfg = { ...DEFAULTS, ...user, ...local };
  cfg.allowedOrigins = (cfg.allowedOrigins || []).flatMap(o => { try { return [new URL(o).origin]; } catch { return []; } });
  if (!SPEEDS[cfg.speed]) cfg.speed = DEFAULTS.speed;
  return cfg;
}
