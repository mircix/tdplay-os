# TDPlay OS — desktop

TDPlay OS as a Mac app, which exists for one reason: **a real browser inside the OS**.

On the web, Artist Websites can only use an `<iframe>`, and about half the web refuses to be framed.
Here the OS *is* Chromium, so its browser uses `<webview>` — Chromium's own views, with their own
sessions, which no site can refuse. The Chrome extension isn't needed in this build at all.

## Running it

```
cd desktop && npm install && npm start
```

The OS is served to the window over a scheme of its own, `tdplay://os`, rather than `file://` — a
standard, secure scheme keeps `fetch()`, `localStorage` and the rest behaving exactly as they do on the
web, and keeps one stable origin so settings and sign-ins survive a restart. In development the files
come from the repo beside this folder; in a packaged build, from `Resources/os`.

## Where links go

Nothing opens a window of its own and nothing leaves for another browser:

- **Instagram** → the panel docked down the right of the desktop (`js/apps/igdock.js`), a `<webview>` on
  its own persistent session, so a sign-in lasts. This is the desktop answer to the Chrome side panel.
- **Everything else** → the OS's own browser, in the Artist Websites window.
- **"Open in My Browser"** → the system browser. That button is the one deliberate way out.

The main process makes sure of it: window-open handlers on the OS page and on every webview send the
address back to the OS to place, and a webview that tries to navigate itself to Instagram is stopped and
handed to the dock instead.

## Still to do

- Package it: `npm run dist:mac` is wired to electron-builder but the icon and signing aren't done.
- The browser wants tabs, history and bookmarks — it is still one view per window.
- The Instagram behaviours the extension learned (reel pages, comments, sound, phone-width layout) are
  not in the dock yet; they would move into a preload for that webview.
