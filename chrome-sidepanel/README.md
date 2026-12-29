# TDPlay OS — Side Panel for Instagram (Chrome)

Docks Instagram in Chrome's side panel, beside whatever you're browsing — the same place
**Ask Gemini** opens. A button also swaps the panel to TDPlay OS itself, and with the extension installed,
clicking Instagram anywhere in TDPlay OS opens it here instead of in a pop-up window.

Instagram refuses to be shown inside another page (`X-Frame-Options: DENY`), which no website can
override. An extension can: this one removes that header **only for its own panel** — frames that belong
to no browser tab — so instagram.com stays unframeable on every website you visit. The same panel-only rule
also makes the request's `Referer` and `Sec-Fetch-*` headers those of an ordinary visit, because Instagram
answers a cross-site frame request with “Sorry, this page isn't available” even when the page is fine.

## Install

Two routes. The Web Store one is what visitors get; the unpacked one is for developing.

### From the Chrome Web Store (visitors)

Not published yet. [`STORE.md`](STORE.md) has the whole submission — listing copy, permission
justifications, privacy answers — and the build command:

```bash
python3 tools/pack_extension.py            # → dist/tdplay-os-sidepanel-<version>.zip
```

Once it's live, put the store id and URL into [`../js/config.js`](../js/config.js). That turns on the
**“Instagram is getting ready”** card: the first time someone on Chrome clicks Instagram in TDPlay OS they
get *Add to Chrome* → Chrome's own confirmation → the card notices the install and opens the panel.

### Unpacked (one minute, no Web Store)

1. Chrome → `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** → choose this `chrome-sidepanel` folder
4. Pin "TDPlay OS — Side Panel for Instagram" to the toolbar; click it to open the panel

## Notes

- You stay signed in as yourself — it's the real instagram.com, just in the panel.
- If Instagram shows a login screen even though you're signed in elsewhere, open
  `instagram.com` in a normal tab once, then reopen the panel.
- The header rule only matches `instagram.com` frames outside any tab (the panel); Instagram inside
  a website keeps its protection, and nothing else on the web is affected.
- Updating: after pulling a new version, press the ⟳ on the extension's card in `chrome://extensions`.
  Coming from 1.0 / 1.1, **Remove** it and **Load unpacked** again instead: since 1.2 the extension has a
  fixed ID (the `key` in `manifest.json`), which is how TDPlay OS finds it.
- Clicking Instagram in TDPlay OS opens the panel through `bridge.js`, which the extension puts into the
  OS's own pages — so no extension id has to match, but the OS page has to be **reloaded** after you
  install or reload the extension (content scripts only reach pages loaded afterwards).
- The ⌕ button opens a search row under the bar. Instagram's own search box doesn't open its results
  inside a frame this narrow, so this loads Instagram's real search page instead — Enter runs it, Esc
  closes the row. **@someone** goes straight to that profile, and so does a pasted instagram.com address.
  Pressing **search in Instagram's own bottom bar** opens this row too, and Instagram's own search field is
  taken off the Explore page — in a frame this narrow it can't open its results, so it only wastes taps.
- Instagram's own links often lead nowhere in a frame: its app gets half way and stops, so a name in Reels
  does nothing, and a name over an open reel shuts the reel and leaves you where you were. `recover.js`
  watches from inside the frame — on `window`, capturing, from `document_start`, so Instagram can't stop the
  event first — and, unless the page is showing the link's own address 500 ms later, goes there itself.
  It watches **pointerdown/pointerup**, not only clicks: closing the reel takes the name out of the page
  before the button comes back up, and a click is only delivered when press and release land on the same
  element, so for that very tap no click event exists at all. A release more than 10px away was a scroll,
  and is left alone — moving isn't enough to count, since closing a reel moves you too. Clicks Instagram
  does handle are left alone, as are links off the site, ⌘/ctrl-clicks and anything meant for its own tab.
- An amber dot appears in the bar when Chrome isn't running `recover.js` inside the Instagram frame. Then
  neither the link rescue nor the not-available reload can work, and nothing out here can change that —
  press the dot for the whole story. No dot means the helper is in there doing its job.
- The ⤢ button beside **TDPlay OS** goes full screen. A side panel is browser furniture, so Chrome may
  refuse the Fullscreen API there; when it does, the button opens whatever the panel is showing as its
  own full-screen window instead — no tabs, no address bar. Press it again, or Esc, to come back.
- Opening the panel starts at Instagram **Home**, wherever you left it last — unless TDPlay OS asked for a
  particular page (Reels, a profile), which it then opens instead.
- If Instagram's app lands on “Sorry, this page isn't available” for a page that is fine, `recover.js`
  notices from inside the frame and the panel loads that address properly. If the same page comes back
  wrong, a small bar offers **Try again** and **Open in a tab** rather than reloading forever.
- **tdplay.site stays in the browser** (1.20.1). Some artists have no website of their own, so the link
  the OS holds for them is their page on tdplay.site — the site TDPlay OS itself is part of. Drawing it
  in the OS's own browser window would be the site inside itself, and the panel is no better a place for
  it, so any tdplay.site address found on a page in the panel or in the OS's frames is handed to a tab of
  the browser instead. The panel can't make a tab on its own, so the worker does it.
- **Spotify and Apple Music open in their apps** (1.19.0). On a page shown inside TDPlay OS, a link to
  open.spotify.com or music.apple.com is turned into the address the app answers to — `spotify:album:<id>`,
  `music://` — and asked for. If an app answers it comes forward; if none does, the page the link pointed
  at opens as it always would. Both kinds of link count, whether or not they wanted a tab of their own.
- **Instagram from a page inside the OS** (1.15.2). The artist pages TDPlay OS frames in its own browser
  window carry social icons, and the Instagram one left for a Chrome tab. `inframe.js` now also runs in
  frames whose ancestor is tdplay.site or the OS itself, and takes that one link into the side panel.
  Only Instagram there — everything else is the OS's business, and is left exactly as it was.
- **Comments** (1.15.6). The comment glyph on a post page goes to `/reels/<id>/` — Instagram's reel
  viewer, where the comments work — and presses its comment button on arrival, so the panel is already
  open when the page lands. A post with no video has no reel viewer, so that one still falls back to the
  sheet below.
- **Comments, the fallback** (1.15.4). A post has two faces and each is good at what the other isn't: opened as a sheet
  over the feed or a grid its comments work but its header won't follow, and loaded as its own page the
  header works and the comments do nothing. So a tap on a post goes to the page, and the comment glyph
  there brings the sheet back — `history.back()` to the list, then press that post again from there,
  which is the one way its app opens the sheet. The press waits for the list to finish arriving, or the
  link is still a plain link and simply walks back to the page it came from.
- **A tap in the feed** (1.15.5) goes to the post's page too, the same as one in a grid — the article's
  own link to the post says where that is. Only the middle of the video counts: Instagram's own controls
  sit on top of it, so a press within 15% of any edge, or on anything labelled audio, like, save, share,
  more and the rest, is left to Instagram. Turning the sound on keeps you on the feed, where you were.
- **Sound** (1.20.0). A watchdog rather than a one-off: it runs with the rest of the sweep, several
  times a second, and holds every `<video>` and `<audio>` on the page in the state you asked for.
  Sound on — the default — means anything muted is unmuted, anything at zero volume turned up, anything
  Instagram meant to autoplay but left stopped is started, and anything claiming to play while its clock
  hasn't moved for 1.5s is nudged; new reels, late-arriving music and replaced pages are caught on the
  next pass. Mute something yourself and the opposite is held just as actively: whatever starts next is
  muted straight back, for the session, until you unmute by hand. (A photo with music has no `<video>`
  at all, only an `<audio>` — which is why those were silent before 1.19.1.) The helper turns it on, but only after you have
  pressed something in the frame, since Chrome refuses sound before that and would pause the video. Mute
  something yourself and it stays muted, on that page and the ones after it, until you turn it back on —
  a mute within 1.5s of a real press is yours, one the player makes on its own is not.
- **↗ works for Instagram too** (1.15.1). `recover.js` reports the frame's address as it browses (nothing
  out here can read a cross-origin frame), so the arrow hands the page you are actually on to a real tab.
- **A reel opens as its own page** (1.15.0). Tapping one in a grid used to open Instagram's sheet over the
  page, whose header is the one link its app won't follow in a frame. `recover.js` stops that press before
  Instagram sees it and goes to the reel's own page instead. Only `/p/<id>/` and `/reel/<id>/` links;
  `/reels/`, a profile and the rest are left alone, and a drag costs nothing since the move is on release.
- **Websites in the panel behave** (1.15.0). `inframe.js` is registered once the all-sites permission is
  granted and acts only in frames whose ancestor is this extension. A link meant for a new tab stays in the
  panel (an Instagram one lands on the Instagram tab), and consent banners are hidden by name: a site's
  "remember my choice" is its own cookie, which Chrome won't hand back to a frame belonging to another
  site, so the banner returns however often it is answered. Nothing is accepted on anyone's behalf.
- **Comments on a photo** (1.18.0). A reel has its viewer; a photo has nothing of the kind, and its
  comments exist only in the column Instagram draws from about 736px up. So the glyph asks the panel to
  lay *that one page* out at 760 and scale it down to fit — the comments column appears, and the page
  goes back to phone width as soon as the frame moves on.
- **One back arrow, not two** (1.18.1). Instagram's own chevron on a post page sits directly under the
  panel's, so it is hidden (visibility, not display, so the header's title stays centred). The panel's
  works everywhere, including the reel viewer, where Instagram offers none.
- **Back and Forward** (1.17.0 / 1.18.0), first in the bar, work on any page — the reel viewer has no back of its own and
  Instagram's pages have none in this layout. A frame's history is closed to the panel, so the panel
  posts `{tdplayBack:true}` to the page and the helper inside walks it: `navigation.canGoBack` first,
  because that is about the frame alone, where `history.back()` would reach past it and step the panel
  itself back when the frame has nowhere to go. It is the browser's own back, so the previous page comes
  back as it was rather than being loaded again, as far as the site allows.
- **Instagram stays phone-shaped** (1.16.0). Instagram decides what to draw from how wide it is: under
  ~736px it lays out as a phone with the bottom bar, above that it becomes the desktop site. Chrome has
  no way to fix a panel's width — that is the person's to drag — so the frame's *layout* width is fixed
  instead, between 360 and 700, and scaled to fill the panel. Narrow: it shrinks rather than cramping.
  Wide: it grows rather than turning into the desktop site. In between, nothing is scaled at all. Only
  Instagram — a website or TDPlay OS in a tab gets the panel's real width.
- **Tabs** (1.14.0). Chrome gives a side panel none, so the panel keeps its own: a frame per thing it is
  holding open, all alive, one on show — coming back to Instagram finds it where you left it instead of
  loading it again. The strip hides itself while there is only one. Five at most; past that the one you
  looked at longest ago makes way. Closing the last one leaves a fresh Instagram tab.
- **Websites in the panel** (1.13.0). A site that refuses to be framed can't go in the OS's own browser
  window, so TDPlay OS hands it to the panel instead: `{site: url}` through `bridge.js`, and the panel
  points its frame there, drops every bar button out of its "on" state and shows a ↗ for opening that site
  in a real tab. The Instagram glyph brings Instagram back. It needs the same permission as below — rule
  `PANEL_ANY` lifts framing for sub_frames with no tab of their own, which in this extension is the panel.
- **Artist websites inside TDPlay OS** (1.12.0). About half of them send X-Frame-Options or a CSP
  `frame-ancestors`, so the OS has to throw them out to a tab. Press *Turn it on* on the extension's
  options page and Chrome asks for access to all sites; after that `sw.js` keeps a session rule that strips
  the framing headers from **sub_frame requests in tabs that have TDPlay OS open** — nothing else, nowhere
  else. `bridge.js` holds a port open per OS frame, so the rule follows those tabs and disappears with the
  last one. Turn it off on the same page and the rule goes with the permission.
- Full screen is left alone — the panel shows beside a window the browser put full screen itself.
