/* Runs inside instagram.com when it is in the side panel. Two jobs: report Instagram's "Sorry, this page
   isn't available" screen to the panel, and rescue link clicks the app swallows. */
(function () {
  if (window.top === window.self) return;                    // an ordinary tab — nothing to do with us
  if (location.pathname.indexOf("/embed") > -1) return;      // Instagram's own post embeds

  // a post's own page: /p/<id>/, /reel/<id>/, or either of those under a profile
  var POST = /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel)\/[^/]+\/?$/;

  function missing() {
    if (/page not found/i.test(document.title)) return true;
    var el = document.querySelector("main") || document.body;
    var t = el ? (el.textContent || "").slice(0, 2000) : "";  // textContent, so this costs no layout
    return /isn.t available/i.test(t) && /link you followed/i.test(t);   // both lines, so a caption can't trip it
  }

  try { chrome.runtime.sendMessage({ igAlive: location.pathname }); } catch (e) { }   // the panel notes we're here

  // Instagram's search box can't open its results in a frame this narrow — it sits there taking taps and
  // giving nothing back. On Explore, where it lives, take it out; the panel's own row does that job.
  function tidySearch() {
    if (!/^\/explore/.test(location.pathname)) return;
    var i = document.querySelector('input[placeholder="Search"], input[aria-label="Search input"]');
    if (!i || i.getAttribute("data-td-tidy")) return;
    i.setAttribute("data-td-tidy", "1");
    var box = i;
    for (var k = 0; k < 2; k++) {                       // take the wrapper too, but only while it holds
      var p = box.parentElement;                        // nothing else of its own
      if (!p || p.querySelector('a[href], button, input:not([data-td-tidy])')) break;
      box = p;
    }
    box.style.display = "none";
  }

  /* Instagram starts every video silent. Turn the sound on — but only once you have touched the page,
     because Chrome refuses sound before that and pauses whatever it was playing. The moment you mute
     something yourself the sound is left alone, here and on every page after it, until you turn it back
     on: a mute within a second and a half of a real press is yours; one Instagram's own player makes is
     not, and is simply turned back up. */
  var MUTED = "tdplay-ig-muted";
  function youMuted() { try { return sessionStorage.getItem(MUTED) === "1"; } catch (e) { return false; } }
  function rememberMute(on) { try { on ? sessionStorage.setItem(MUTED, "1") : sessionStorage.removeItem(MUTED); } catch (e) { } }
  var touched = 0, setting = false, watch = new WeakMap();

  /* The sound watchdog. It runs with the rest of the sweep, several times a second, and its job is to
     keep every piece of media on the page in the state you asked for — not to set it once and hope.

     Sound on (the default): anything muted is unmuted, anything at zero volume is turned up, anything
     Instagram meant to autoplay but left stopped is started, and anything that claims to be playing
     while its clock hasn't moved for a second and a half is nudged. New posts, new reels, a photo whose
     music arrives late, a page that replaced itself — all of it is caught on the next pass.

     Sound off, because you muted something yourself: the opposite, just as actively. Whatever Instagram
     starts next is muted straight back, so one mute holds for the session instead of lasting until the
     next video. Unmute anything by hand and it switches back. */
  function hush(v, on) {
    setting = true;
    try { v.muted = on; if (!on && !v.volume) v.volume = 1; } catch (e) { }
    setting = false;
  }
  function nudge(v) { try { var p = v.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }

  function sound() {
    var silent = youMuted();
    var vs = document.querySelectorAll("video, audio");
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i];
      if (!v.getAttribute("data-td-sound")) {                    // one listener per element, ever
        v.setAttribute("data-td-sound", "1");
        v.addEventListener("volumechange", function () {
          if (setting) return;                                   // that one was ours
          if (Date.now() - touched < 1500) rememberMute(this.muted);   // near a real press: yours
        });
      }

      if (silent) { if (!v.muted) hush(v, true); continue; }     // you asked for silence; hold it

      if (v.muted || !v.volume) {
        var playing = !v.paused;
        hush(v, false);
        // Chrome answers a refusal to play aloud by pausing. Put it back and try again next pass.
        if (playing) (function (m) {
          setTimeout(function () {
            if (!m.paused) return;
            hush(m, true);
            nudge(m);
          }, 150);
        })(v);
        else if (v.autoplay && touched) nudge(v);                // silent and stopped: start it
      } else if (v.paused && v.autoplay && touched) {
        nudge(v);
      }

      // playing, audible, and yet going nowhere: a stalled element sounds exactly like a muted one
      var mark = watch.get(v), now = Date.now();
      if (!mark || mark.t !== v.currentTime) watch.set(v, { t: v.currentTime, at: now });
      else if (!v.paused && now - mark.at > 1500) { watch.set(v, { t: v.currentTime, at: now }); nudge(v); }
    }
  }

  // The panel has a Back button of its own now, in the bar, and it works on every page — including the
  // reel viewer, where Instagram offers none. Its own chevron on a post page sits directly under ours,
  // two arrows a few pixels apart, so take that one out of the way. Hidden rather than removed, so the
  // header's title stays where it is.
  function tidyBack() {
    if (!POST.test(location.pathname)) return;
    var g = document.querySelector('[aria-label="Back" i]');
    if (!g || g.getAttribute("data-td-back")) return;
    g.setAttribute("data-td-back", "1");
    (g.closest('[role="button"], button, a') || g).style.visibility = "hidden";
  }

  var reported = "", said = "";
  setInterval(function () {
    tidySearch();
    tidyBack();
    sound();
    var where = location.pathname + location.search;
    // the panel can't read this frame, so tell it where we are: that is what its ↗ hands to a real tab
    if (where !== said) { said = where; try { chrome.runtime.sendMessage({ igWhere: where }); } catch (e) { } }
    if (!missing()) { reported = ""; return; }           // fine again — a later failure here is worth reporting
    if (reported === where) return;                          // already told the panel about this one
    reported = where;
    try { chrome.runtime.sendMessage({ igError: where }); } catch (e) { }
  }, 700);

  /* Instagram's own links often lead nowhere in here. In a frame it is a third-party to itself, so some of
     what its app keeps between pages is cut off from it, and the handler that should carry you to a profile
     gets half way: a tap on a name in Reels does nothing at all, and a tap on the name over an open reel
     shuts the reel and leaves you back where you were. The link itself is sound, so: watch every click, and
     unless the page is showing the link's own address a moment later, go there ourselves. Moving isn't
     enough to count — closing the reel moves you too, just not where you asked to go.
     On window, capturing, from document_start: Instagram's app can stop a click before it reaches the
     document, and a listener added later than theirs would never hear it. */
  function arrived(u) {
    if (location.pathname.replace(/\/+$/, "") !== u.pathname.replace(/\/+$/, "")) return false;
    return !u.search || u.search === location.search;
  }
  // Instagram's bottom bar: its search tab is the Explore link, labelled Search on the item or its glyph.
  function searchTab(el) {
    var lab = (el.getAttribute("aria-label") || "").trim();
    if (!lab) { var g = el.querySelector("svg[aria-label]"); lab = g ? (g.getAttribute("aria-label") || "").trim() : ""; }
    if (/^search$/i.test(lab)) return true;
    var href = (el.getAttribute("href") || "").replace(/\/$/, "");
    return href === "/explore";
  }

  /* Instagram's own links often lead nowhere in here. In a frame it is a third-party to itself, so some of
     what its app keeps between pages is cut off from it, and the handler that should carry you to a profile
     gets half way: a tap on a name in Reels does nothing at all, and a tap on the name over an open reel
     shuts the reel and leaves you back where you were. The link itself is sound, so: unless the page is
     showing that link's own address a moment later, go there ourselves. Moving isn't enough to count —
     closing the reel moves you too, just not where you asked to go.

     Watched from pointerdown, not only from click: closing the reel pulls the name out of the page before
     the mouse comes back up, and a click is only delivered when the press and the release land on the same
     element — so for the very tap this is here to rescue, no click event is ever dispatched. A press and a
     release in the same spot is the tap; a release somewhere else was a scroll, and is left alone. */
  function arrived(u) {
    if (location.pathname.replace(/\/+$/, "") !== u.pathname.replace(/\/+$/, "")) return false;
    return !u.search || u.search === location.search;
  }
  function plain(e) { return !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey; }
  function linkAt(e) {
    var el = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!el || el.hasAttribute("download")) return null;
    var target = (el.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") return null;             // meant for a tab of its own
    var href = el.getAttribute("href");
    if (!href || href.charAt(0) === "#") return null;
    var u; try { u = new URL(href, location.href); } catch (err) { return null; }
    if (u.origin !== location.origin) return null;             // only instagram.com, and only in this frame
    return u;
  }
  var pending = {};
  function rescue(u) {
    if (!u || arrived(u) || pending[u.href]) return;            // already there, or already watching this one
    pending[u.href] = 1;
    setTimeout(function () {
      delete pending[u.href];
      if (arrived(u)) return;                                   // Instagram's own routing got there first
      location.assign(u.href);
    }, 500);
  }

  /* Tapping a reel in a grid opens it as a sheet over the page, and the name on that sheet is the one link
     Instagram's app won't follow in here. Its own full page for the same reel — the one with a back arrow
     and the name across the top — has no such trouble: the header is the page's, not a layer over it. So a
     tap on a post or a reel goes straight to that page, and the sheet never opens. Stopped at the press,
     before Instagram's app sees it; the move to the page happens on release, so a drag still costs nothing. */
  // Like and repost happen where they are, so they work. The comment glyph asks the app for a layer over
  // the page, and that layer never arrives in a frame. /p/<id>/comments/ is no use either: Instagram
  // sends it straight back to the post, which only looks like a reload. What the page does have is its
  // own "View all N comments" line, so press that; failing that, put the cursor in the comment box.
  function isCommentGlyph(e) {
    if (!POST.test(location.pathname)) return false;                // only on a post's own page
    if (!e.target || !e.target.closest) return false;
    if (e.target.closest('[aria-label="Comment" i]')) return true;  // the press landed on the glyph
    var btn = e.target.closest('[role="button"], button');          // or on the button around it
    return !!(btn && btn.querySelector('[aria-label="Comment" i]'));
  }
  /* The two faces of a post, and each is good at something the other isn't. Opened over the feed or a
     grid, Instagram's app keeps the comments working but won't follow the name in its header. Loaded as
     its own page, the name works and the comments do nothing. So: a tap on a post goes to the page (see
     POST above), and the comment glyph there brings the sheet back — step back to the list behind it and
     press the post again from there, which is the one way its app opens the sheet. */
  // A reel has a third face, and it is the good one for this: /reels/<id>/ is Instagram's reel viewer,
  // with the comments down the side where they work. That is where the comment glyph goes.
  function reelsView(path) {
    var m = /\/(?:p|reel)\/([^/]+)\/?$/.exec(path || "");
    return m ? "/reels/" + m[1] + "/" : null;
  }
  /* Widening the page is only half of it: Instagram needs a moment to draw the comments column, and
     until it has, nothing has visibly happened — which is why the glyph wanted pressing twice. So wait
     for the width to arrive, then open the thread and put the cursor in the box. One press, comments. */
  var COUNT = /^view (all )?[\d,.]* ?comments?$|^[\d,.]+ comments?$|^view comments?$/i;
  function whenWide() {
    var tries = 0;
    (function look() {
      if (innerWidth < 736) { if (++tries < 25) setTimeout(look, 150); return; }
      var all = document.querySelectorAll('a[role="link"], div[role="button"], button, span');
      for (var i = 0; i < all.length; i++) {
        var t = (all[i].textContent || "").trim();
        if (t.length < 40 && COUNT.test(t)) {                 // the thread is folded: unfold it
          ours = true;
          try { all[i].click(); } finally { setTimeout(function () { ours = false; }, 0); }
          break;
        }
      }
      var box = document.querySelector('textarea, [contenteditable="true"]');
      if (box) { try { box.focus(); } catch (e) { } }
    })();
  }

  var WANT = "tdplay-ig-sheet";
  var ours = false;                                  // the click just below is this script's, not yours
  function toSheet() {
    try { sessionStorage.setItem(WANT, location.pathname.replace(/\/+$/, "")); } catch (e) { return false; }
    history.back();
    return true;
  }
  // back on the list: find that post and press it, which is what puts the sheet over the page
  function sheetWanted() {
    var want;
    try { want = sessionStorage.getItem(WANT); } catch (e) { return; }
    if (!want) return;
    var tries = 0;
    function look() {
      var links = document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]');
      for (var i = 0; i < links.length; i++) {
        var h = links[i].getAttribute("href") || "";
        var u; try { u = new URL(h, location.href); } catch (e) { continue; }
        if (u.pathname.replace(/\/+$/, "") !== want) continue;
        try { sessionStorage.removeItem(WANT); } catch (e) { }
        ours = true;
        try { links[i].click(); } finally { setTimeout(function () { ours = false; }, 0); }
        return;
      }
      if (++tries < 12) return setTimeout(look, 300);             // the list is still coming back
      try { sessionStorage.removeItem(WANT); } catch (e) { }      // not there: stay where we are
    }
    // Pressed too early, the link is still a plain link and simply walks back to the page we came from.
    // Let the list finish arriving and wire itself up first.
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(look, 400); });
    else setTimeout(look, 400);
  }
  sheetWanted();

  // Landing in the reel viewer, open its comments at once: that is what the glyph was pressed for.
  var OPEN = "tdplay-ig-comments";
  function openCommentsHere() {
    var want;
    try { want = sessionStorage.getItem(OPEN); } catch (e) { return; }
    if (!want || location.pathname.replace(/\/+$/, "") !== want) return;
    var tries = 0;
    function look() {
      var g = document.querySelector('[aria-label="Comment" i]');
      if (g) {
        try { sessionStorage.removeItem(OPEN); } catch (e) { }
        ours = true;
        try { (g.closest('[role="button"], button') || g).click(); } finally { setTimeout(function () { ours = false; }, 0); }
        return;
      }
      if (++tries < 15) return setTimeout(look, 300);            // the viewer is still arriving
      try { sessionStorage.removeItem(OPEN); } catch (e) { }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(look, 400); });
    else setTimeout(look, 400);
  }
  openCommentsHere();

  // In the feed a tap on a post opens the same kind of sheet a grid does, with the same dead header. The
  // article carries its own link to the post, so go to that page instead. Only a press on the post
  // itself: anything that is already a link or a button keeps doing its own job.
  // Instagram's own controls sit on top of the video — the speaker in one corner, the star and the dots
  // in the other — and pressing one of those means that control, not the post.
  var CONTROL = /audio|sound|mute|volume|like|save|share|comment|more|option|follow|profile|story|tag|caption|translat/i;
  function feedPost(e) {
    if (POST.test(location.pathname)) return null;                 // already on one
    if (!e.target || !e.target.closest) return null;
    if (e.target.closest('a[href], button, [role="button"], input, textarea')) return null;
    if (e.target.closest('[role="dialog"]')) return null;          // inside the sheet: its own business
    var lab = e.target.closest("[aria-label]");
    if (lab && CONTROL.test(lab.getAttribute("aria-label") || "")) return null;
    var art = e.target.closest("article");
    if (!art) return null;
    // and it has to be the video itself, in the middle of it: the corners belong to those controls
    var m = art.querySelector("video") || art.querySelector("img");
    if (!m) return null;
    var r = m.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    var padX = r.width * 0.15, padY = r.height * 0.15;
    if (e.clientX < r.left + padX || e.clientX > r.right - padX) return null;
    if (e.clientY < r.top + padY || e.clientY > r.bottom - padY) return null;
    var a = art.querySelector('a[href*="/p/"], a[href*="/reel/"]');
    if (!a) return null;
    var u; try { u = new URL(a.getAttribute("href"), location.href); } catch (err) { return null; }
    return POST.test(u.pathname) ? u.href : null;
  }

  // The panel's Back button: only the page itself can walk its own history. navigation.canGoBack is about
  // this frame alone — history.back() would reach past it and step the panel itself back when the frame
  // has nowhere to go, so ask that first and do nothing when the answer is no.
  window.addEventListener("message", function (e) {
    if (!e.data || e.data.tdplayBack !== true) return;
    if (e.origin !== "chrome-extension://" + chrome.runtime.id) return;
    try {
      if (window.navigation && typeof navigation.canGoBack === "boolean") {
        if (navigation.canGoBack) navigation.back();
        return;
      }
    } catch (err) { }
    history.back();
  });
  window.addEventListener("message", function (e) {
    if (!e.data || e.data.tdplayForward !== true) return;
    if (e.origin !== "chrome-extension://" + chrome.runtime.id) return;
    try {
      if (window.navigation && typeof navigation.canGoForward === "boolean") {
        if (navigation.canGoForward) navigation.forward();
        return;
      }
    } catch (err) { }
    history.forward();
  });

  var press = null;
  window.addEventListener("pointerdown", function (e) {
    touched = Date.now();                                        // Chrome will allow sound from now on
    if (!plain(e)) { press = null; return; }
    var u = linkAt(e);
    press = { u: u, jump: (u && POST.test(u.pathname) ? u.href : null) || feedPost(e), comments: isCommentGlyph(e),
              x: e.clientX, y: e.clientY, t: Date.now() };
    if (press.jump || press.comments) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener("pointerup", function (e) {
    var p = press; press = null;
    if (!p || (!p.u && !p.jump && !p.comments)) return;
    if (Math.abs(e.clientX - p.x) > 10 || Math.abs(e.clientY - p.y) > 10) return;   // a drag, not a tap
    if (Date.now() - p.t > 1200) return;                                            // a long press
    if (p.comments) {
      e.preventDefault(); e.stopImmediatePropagation();
      // A reel has a viewer of its own; a photo doesn't, and its comments only exist in the column
      // Instagram draws once the page is wide enough. The panel can lay this one page out that wide
      // and scale it down, so ask for that rather than going anywhere.
      var view = document.querySelector("video") && reelsView(location.pathname);
      if (view) {
        try { sessionStorage.setItem(OPEN, view.replace(/\/+$/, "")); } catch (e) { }
        location.assign(location.origin + view);
      } else {
        try { chrome.runtime.sendMessage({ igWide: location.pathname + location.search }); } catch (e) { }
        whenWide();
      }
      return;
    }
    if (p.jump) { e.preventDefault(); e.stopImmediatePropagation(); location.assign(p.jump); return; }
    rescue(p.u);
  }, true);
  window.addEventListener("pointercancel", function () { press = null; }, true);

  window.addEventListener("click", function (e) {
    if (ours || !plain(e)) return;                              // let the browser's own do its thing
    var tab = e.target && e.target.closest ? e.target.closest('a[href], [role="link"], [role="button"]') : null;
    if (tab && searchTab(tab)) { try { chrome.runtime.sendMessage({ igSearch: true }); } catch (err) { } }
    rescue(linkAt(e));
  }, true);
})();
