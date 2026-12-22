// Talks to the eBlast app on this computer.
// On the computer itself the page and the app share an address. On the hosted page (GitHub Pages) the app is
// reached at localhost:3000 (or ?port=4000); the browser may ask once to let the site reach your computer.
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const HOSTED = !LOCAL;
const BASE = LOCAL ? '' : 'http://localhost:' + (+new URLSearchParams(location.search).get('port') || 3000);
const reach = LOCAL ? {} : { targetAddressSpace: 'loopback' };

async function request(path, options = {}) {
  const res = await fetch(BASE + '/api/' + path, { ...options, ...reach });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong.');
    err.login = !!data.login; // the server says: Facebook needs a login first
    throw err;
  }
  return data;
}

export const api = {
  status: () => request('status'),
  post: (path, body = {}) => request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  upload: async file => (await request('upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file })).id,
};
