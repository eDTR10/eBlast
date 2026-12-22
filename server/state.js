// Everything the page can see. One task (send, names, collect, login, check) runs at a time.
export const state = {
  browser: '', // browser id the page is open in (edge, chrome, brave...)
  browserUsed: '',
  busy: null, // 'send' | 'names' | 'collect' | 'login' | 'check' | null
  stop: false,
  // Facebook session: unknown | ok | required | logging-in
  auth: { state: 'unknown', note: '' },
  // Send: phase is idle | starting | sending | done | login-required
  job: { running: false, phase: 'idle', note: '', results: {} },
  names: { running: false, note: '', results: {} },
  collect: { running: false, note: '', found: [] },
};

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const short = e => String((e && e.message) || e).split('\n')[0].slice(0, 400);

// Waits, but ends early when Stop is pressed.
export async function pause(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end && !state.stop) await sleep(150);
}

// Takes the lock for a task. Returns false when something else is running.
export function begin(task) {
  if (state.busy) return false;
  state.busy = task;
  state.stop = false;
  return true;
}
export function finish() {
  state.busy = null;
  state.stop = false;
}
