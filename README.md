# eBlast

Write one announcement and send it to all your Messenger group chats, or only the ones you pick.
eBlast is the React version of "Multiple GC sender": same idea, new structure, plus a login check and
automatic GC collecting, a Google Sheet of LGUs, and separate V1 / V2 messages.

## Run

    npm install          (first time only)
    npm start            builds the page the first time, then opens http://localhost:3000

The hosted page starts the app by itself when you open it (`npm run launcher:on` sets that up; the installers do it for you). The app closes a few minutes after the page is closed. Remove the launcher with `npm run launcher:off`.

Needs Node 20+ and a Chromium browser (Edge, Chrome, Brave, Vivaldi or Opera). eBlast opens the same browser you opened the page in, with its own saved Facebook login per browser. A web page cannot control tabs you already have open, so it opens its own window. Firefox and Safari cannot be driven; Edge or Chrome is used instead.

For development: `npm run dev` (Vite page on :5173 with hot reload, server on :3000 restarting on edits).
After changing the page, `npm run build` (or `npm start -- --build`) updates what `npm start` serves.

## Hosted page (GitHub Pages)

The screen is published at **https://edtr10.github.io/eBlast/** by the workflow in `.github/workflows/deploy.yml`
(Settings > Pages > Source: Deploy from a branch > gh-pages). A web page cannot drive your browser, so sending still happens in
the small eBlast app on your computer: the hosted page finds it at `http://localhost:3000` (add `?port=4000`
if you changed the port) and the browser asks once to let the site reach your computer. Only the sites listed in
`allowedOrigins` in `config.json` may use the app, so other websites cannot send from your account.

- Without the app running, the hosted page opens but cannot send, sync the sheet or collect chats.
- Your GC list and drafts are saved in the browser, per address: the hosted page and `localhost:3000` have
  separate lists. Use Add GCs > Move list to carry one over.
- `config.local.json` (not committed) holds settings for this computer, for example
  `{ "sheetUrl": "https://docs.google.com/spreadsheets/d/…" }`. It overrides `config.json`.

## How it works

0. **Add GCs** (top right) opens a settings-style window: Google Sheet, From Messenger, Paste links, Move list.
   **Go to Sheet** opens your sheet in a new tab so you can add a URL or another LGU, then press Sync.
   The screen reads top to bottom: 1 Message construction, 2 Preview (as any GC), 3 Send. **Your GCs** has
   filters (version, province, status, selection, search); the send buttons use exactly the GCs shown.
1. **Log in once.** If Facebook is not logged in, eBlast does not type anything. It stops, comes back to the
   page and shows a red box: **Log in to Facebook**. That opens a browser window on Facebook's login page;
   when you are in, eBlast notices, closes it and says so. The login is kept in `~/.blast/browser-profile`.
   The check is fast: it reads the saved session before opening any chat, and again whenever Facebook
   shows its login page in the middle of a run. GCs not sent yet stay in your list.
2. **Get your GCs in.** **Collect my GCs from Messenger** opens your chat list, scrolls to the end and adds
   every chat with its name (not selected yet, since the list also holds one-to-one chats). Or paste links
   yourself, one per line. Export / Import moves the list to another computer.
   **The Facebook account must be a member of every GC.** If it is not, Messenger shows "content isn't
   available" and that GC is marked **Not in this GC** within about 6 seconds (the rest still go out). Add the
   account to the GC, then use Resend. The same applies to reading GC names. Collect only lists chats the account is in.
3. **Send.** Write the message (`@LGU` becomes each GC's name), attach files if you want, then:
   - **Send to all**: every GC in the list that was not sent yet.
   - **Send to selected**: only the ticked ones.

   The bar at the bottom shows who was sent to. **Stop sending** stops after the current GC.
4. **Speed.** Careful (5–10 s between GCs), Balanced (3–6 s, default), Fast (1–3 s). Pages are loaded without
   pictures and fonts, and eBlast moves on as soon as Messenger has taken a message instead of waiting a
   fixed time.

## Google Sheet, versions and separate messages

- **Sync from sheet** reads the sheet (shared "Anyone with the link can view") with the columns
  `LGU Name, Province, Group Chat URL, Version, Type of System`. The link is saved in `config.json` (`sheetUrl`).
  Run it again any time: rows already in the list are updated and keep their Sent marks. The same LGU can be
  listed under V1 and V2; they are kept as two entries.
- Rows with no Group Chat URL are kept but cannot be sent yet. **Collect my GCs from Messenger** links a chat to
  the LGU whose name it contains (province, then version, break ties); chats that match nothing are added as new
  GCs. **Copy links column** copies the URLs in sheet order so you can paste them into the sheet (eBlast cannot
  write to the sheet itself).
- **Send to** (All versions / V1 only / V2 only) limits the list and every send button to that version.
- **Different message for V1 and V2** gives each version its own message (tabs). Send to all versions then
  sends each GC the message of its own version, in one run. A GC with no message for its version is left out
  (the confirmation says how many).
- Placeholders: `{name}` `{province}` `{version}` `{system}` `{date}` `{day}` `{time}`. If a GC has no value for a
  placeholder the message uses, eBlast stops and points at that GC instead of sending a blank.

One at a time still works: **Open** on a GC copies the message and opens the GC, then you press Ctrl+V and Enter.

> Facebook's rules do not allow automated messages from a personal account, and it may restrict the
> account that sends them. Keep the list to your real GCs, and prefer Careful or Balanced.
> Messenger's page changes now and then; if sending or collecting stops working, the selectors in
> `server/send.js` and `server/tasks.js` are the place to update.

## Structure

    eBlast/
      index.html            page shell for Vite
      vite.config.js        React plugin; /api proxy to the server in development
      config.json           speed, blockMedia, allowedOrigins, profileDir
      public/               favicon
      scripts/
        dev.js              npm run dev: server + Vite
        start.js            npm start: build if needed, run the server
        launcher.js         lets the web page start the app on demand (eblast:// link)
      server/               Node, no framework
        index.js            HTTP: API, uploads, serves dist/; only reachable from this computer
        config.js           ports, speeds, config.json
        state.js            what the page can see; one browser task at a time
        browser.js          opens Edge/Chrome, login detection, opening a chat
        send.js             type, attach and send one message
        tasks.js            send, collect GCs, read names, log in, check login
      src/                  React
        main.jsx, App.jsx   entry and the page's logic
        components/         Header, LoginBanner, AddGcs, Composer, GcList, GcRow, ProgressDock, Dialogs, ...
        hooks/              useGcs (list + saving), useServer (status polling), useTheme
        lib/                api, store (reducer + localStorage), links, clipboard
        styles/app.css      colors at the top, in :root

## API (local only)

| Route | What it does |
| --- | --- |
| `GET /api/status` | what the server is doing, login state, send / names / collect progress |
| `POST /api/login` | opens the login window and waits for you to log in |
| `POST /api/auth/check` | quick, invisible check of the saved login |
| `POST /api/collect` | collects your Messenger chats |
| `POST /api/names` | reads GC names for links saved without one |
| `POST /api/upload?name=` | stores a file to attach (deleted after the run) |
| `POST /api/send` | `{ items: [{id, link, text}], files: [ids], speed }` |
| `POST /api/stop` | stops after the current step |

Requests must come from `localhost` (or an address in `allowedOrigins`), so other websites cannot send
from your account. Only Facebook and Messenger links are accepted.

## Data

The GC list is saved in the browser's localStorage under `blast:v1`:

    { "text": "draft", "items": [["id", { "name", "link", "at", "on", "done", "sent" }]] }

`on` is selected, `done` is when it was opened or sent (or null), and `sent` is true when eBlast sent it.
It also reads the old `lgu-gc-sender` key, so a list from the old app on the same address carries over.
To reuse the old app's Facebook login, set `"profileDir"` in `config.json` to
`C:/Users/<you>/.lgu-gc-sender/messenger-profile` (close the old app first).
