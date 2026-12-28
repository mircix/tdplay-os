# Chrome Web Store submission — TDPlay OS Instagram side panel

Everything the Developer Dashboard asks for, in the order it asks. Build the upload with:

```
python3 tools/pack_extension.py --version 1.2.0
```

→ `dist/tdplay-os-sidepanel-1.2.0.zip` (the `key` is dropped automatically; the Web Store issues its own id).

---

## 0. Before the first upload

1. Sign in at **[chrome.google.com/webstore/devconsole](https://chrome.google.com/webstore/devconsole)** with the Google
   account that should own the item, and pay the **one-off US$5** developer registration fee.
2. Fill in the account's **contact email and verify it** — an unverified email blocks publishing.
3. **Add new item** → upload the zip. Nothing is public until you press *Submit for review*.

## 1. Store listing

| Field | Value |
| --- | --- |
| **Name** | `TDPlay OS — Side Panel for Instagram` |
| **Summary** (132 max) | `Dock the real Instagram in Chrome's side panel, beside whatever you're browsing — and beside TDPlay OS.` |
| **Category** | Social & Communication |
| **Language** | English (United Kingdom) |

**Description**

```
Instagram, docked in Chrome's side panel — the same place Ask Gemini opens — so it sits beside
whatever you're reading instead of taking over a tab.

• The real instagram.com, signed in as you. Your feed, Reels, Explore, DMs and notifications.
• A row of buttons across the top of the panel: Home, Reels, Explore, DMs, and a reload.
• One more button puts TDPlay OS in the panel instead — the music desktop at tdplay.site.
• Click Instagram anywhere in TDPlay OS and it opens here, not in a pop-up window.

Why an extension is needed: Instagram sends headers that stop any other page from displaying it,
and no website can override them. Inside its own panel this extension removes those headers so the
page renders. The rule is limited to frames that belong to no browser tab — which is what a side
panel is — so instagram.com keeps its protection on every website you visit.

It collects nothing: no accounts, no analytics, no servers of ours. The one thing it remembers is
which Instagram page to show when you click Instagram in TDPlay OS, in Chrome's session storage,
cleared when Chrome closes.

Not affiliated with, endorsed by or sponsored by Instagram or Meta.
Open source: github.com/mircix/tdplay-os/tree/main/chrome-sidepanel
```

**Screenshots** — at least one, 1280×800 PNG (up to five). Take them in Chrome with the extension
installed, then pad them to the exact size:

```
python3 tools/store_shot.py ~/Desktop/shot.png dist/store-1.png
```

Worth capturing: (1) the panel on Instagram beside TDPlay OS, (2) the panel open beside an ordinary
website, (3) the panel's TDPlay OS button, (4) the "Instagram is getting ready" card in TDPlay OS.

**Small promo tile** 440×280 (optional, needed only for featuring):

```
python3 tools/store_shot.py --tile dist/store-tile.png
```

## 2. Privacy tab

**Single purpose**

```
Show instagram.com in Chrome's side panel, docked beside the page you're browsing.
```

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `sidePanel` | The extension's only interface is the side panel it opens. |
| `declarativeNetRequestWithHostAccess` | Two session rules, both limited to instagram.com sub-frames that belong to no tab — the side panel. One removes the X-Frame-Options / CSP headers that stop Instagram rendering there. The other sets the request's `Referer` and `Sec-Fetch-*` headers to those of an ordinary visit to instagram.com, because Instagram serves its “this page isn't available” screen to a cross-site frame request. Instagram keeps its protection in ordinary tabs and on every website. |
| `storage` | One value in `chrome.storage.session`: the Instagram path the panel should open when the user clicks Instagram in TDPlay OS. Cleared when Chrome closes. |
| Host access to `https://*.instagram.com/*` | The panel shows instagram.com, and the header rule applies to it. |
| Content script on `https://mircix.github.io/*` (`bridge.js`) | TDPlay OS is served there. The script marks the page so the site can tell the extension is installed, and relays a click on Instagram to the extension — from inside that click, which is the only moment Chrome allows a side panel to open. It reads nothing from the page. |
| Content script on `https://*.instagram.com/*` (`recover.js`) | Instagram's own app sometimes renders its “this page isn't available” screen for a page that loads fine in a tab. The script reports that to the panel, which reloads the address properly. It reads nothing else, sends nothing anywhere, and returns immediately unless the page is in a frame. |
| Host access to `https://mircix.github.io/*` | TDPlay OS (hosted there) asks the extension whether it is installed and to open the panel on an Instagram page, via `externally_connectable`. |
| Remote code | **No.** All code is in the package; nothing is fetched and executed. The panel only displays instagram.com in an iframe. |

**Data usage** — tick nothing. Then the three certifications:

* I do not sell or transfer user data to third parties, outside of the approved use cases — **yes**
* I do not use or transfer user data for purposes unrelated to my item's single purpose — **yes**
* I do not use or transfer user data to determine creditworthiness or for lending purposes — **yes**

**Privacy policy URL**

```
https://mircix.github.io/tdplay-os/extension-privacy.html
```

**Notes for the reviewer** (the "Justification" free-text box, or an email reply if they ask)

```
The item exists because instagram.com cannot be framed. The single declarativeNetRequest session rule
removes framing/isolation headers only for instagram.com sub-frame requests with tabId -1
(TAB_ID_NONE), i.e. requests made by the extension's own side panel. A second rule, under the same
condition, sets Referer and the Sec-Fetch-* headers on those requests to what an ordinary visit to
instagram.com sends, because Instagram answers a cross-site frame request with its "this page isn't
available" screen; the panel shows the user's own Instagram, so that is what the request represents. Requests in real tabs are
untouched, so no website can frame Instagram because this is installed. The rule is a session rule
added by the panel page when it opens, not a static ruleset, so it does not exist while the panel
is closed. Source: github.com/mircix/tdplay-os/tree/main/chrome-sidepanel (panel.js).
```

## 3. Distribution

* Visibility **Public** (or Unlisted while you try it — the install link still works, and TDPlay OS's
  "Add to Chrome" card works the same).
* All regions.
* No ads, no payments.

Then **Submit for review**. Google usually answers within a few days; first submissions and
header-modifying extensions can take longer.

## 4. After it's published

The store gives the item a new id, visible in its URL:
`https://chromewebstore.google.com/detail/tdplay-os-instagram-side-panel/`**`<id>`**

Put both into [`js/config.js`](../js/config.js):

```js
  sidePanelIds: ["<the store id>"],
  sidePanelStoreUrl: "https://chromewebstore.google.com/detail/tdplay-os-instagram-side-panel/<the store id>"
```

then `python3 tools/stamp.py` and commit. That switches on the **"Instagram is getting ready"** card:
the first time a visitor on Chrome clicks Instagram, they get Add to Chrome → Chrome's own confirmation
→ the card notices the install by itself and opens the panel. Everyone else keeps the pop-up window.

Chrome cannot install an extension without that confirmation — no website can, by design since 2018 —
so the card walks the visitor through it rather than pretending to install anything.

## 5. Other browsers

No browser lets a website install an extension by itself — Chrome removed that in 2018 and the rest never
had it. Every route below ends with the person pressing *Add* in their own browser's dialog. What differs
is how many of them can reach it at all:

| Browser | What's possible |
| --- | --- |
| **Chrome** | The listing above. The OS's card does the rest. |
| **Edge** | Same zip, nothing to change — Edge is Chromium and has the same `sidePanel` API. Either publish it free at [partner.microsoft.com/dashboard/microsoftedge](https://partner.microsoft.com/dashboard/microsoftedge) (no fee, separate review), or leave it: Edge installs from the Chrome Web Store once the visitor allows extensions from other stores. |
| **Firefox** | A port, not a repackage. Firefox has no `sidePanel` — it has `sidebarAction`, which opens differently — and its `declarativeNetRequest` doesn't cover the header rewriting this needs, so that part would move to blocking `webRequest`. Worth doing only if Firefox visitors show up. |
| **Safari** | Not realistic. Safari has no sidebar API for extensions at all, and extensions ship inside a Mac app through the App Store. |

Everyone else keeps the pop-up window, which needs nothing installed.

## 6. Updating later

Bump the version, pack, upload the new zip over the same item:

```
python3 tools/pack_extension.py --version 1.3.0
```

The published id never changes, so `js/config.js` stays as it is.

## 7. The all-sites permission (from 1.12.0)

1.12.0 adds `optional_host_permissions: ["http://*/*", "https://*/*"]`. It is **optional**: Chrome asks for
it only when someone presses *Turn it on* on the extension's options page, and nothing in the extension
touches another site until they do. Reviewers look hard at this one, so answer the dashboard honestly:

**Why does your extension need "host permissions for all sites"?**

> TDPlay OS (tdplay.site, served from mircix.github.io/tdplay-os) is a music desktop whose "Artist Websites"
> window shows an artist's own site inside the app. About half of those sites send X-Frame-Options or a CSP
> frame-ancestors header, so Chrome refuses to render them and the app has to push them out to a separate
> tab. With the user's permission the extension removes those framing headers — through a declarativeNetRequest
> session rule restricted to sub_frame requests in tabs that have TDPlay OS open, and removed the moment the
> last such tab closes. Artists' websites can be at any address, so no narrower host list is possible. The
> permission is optional, requested from the options page on an explicit click, and revocable there. The
> extension reads no page content and sends nothing anywhere.

**If asked about remote code or data collection:** unchanged — none, and none.

Point them at `sw.js` (the `UNFRAME` rule, `rebuild()`, the port bookkeeping) and `options.js`.

## 8. The scripting permission (from 1.15.0)

The dashboard refuses to submit without a justification for `scripting`. Paste this into the Privacy
practices tab, in the box for that permission:

> The extension registers one content script, inframe.js, at runtime with
> chrome.scripting.registerContentScripts, and only after the user turns on the optional all-sites
> permission on the extension's options page. It is registered this way rather than declared in the
> manifest because it must appear and disappear together with that optional permission, which the user can
> revoke at any time. The script acts only inside frames whose ancestor origin is this extension — that is,
> pages shown in this extension's side panel. There it keeps a site's outgoing links inside the panel
> instead of opening new Chrome tabs, and hides cookie-consent banners, which a framed site can never
> remember the answer to because Chrome will not return its cookie to a frame embedded in another site. It
> reads no page content and sends nothing to any server; the only message it sends is the clicked URL, to
> this extension's own service worker. chrome.scripting is used for nothing else: no executeScript into
> pages, and no remote code.

Remember **Save draft** before **Submit for review** — the dialog that lists missing justifications does
not save what you type.
