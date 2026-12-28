/* Runs inside instagram.com when it is in the side panel. Two jobs: report Instagram's "Sorry, this page
   isn't available" screen to the panel, and rescue link clicks the app swallows. */
(function () {
  if (window.top === window.self) return;                    // an ordinary tab — nothing to do with us
  if (location.pathname.indexOf("/embed") > -1) return;      // Instagram's own post embeds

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
  var touched = 0, setting = false;
  function sound() {
    if (!touched || youMuted()) return;
    var vs = document.querySelectorAll("video");
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i];
      if (!v.getAttribute("data-td-sound")) {
        v.setAttribute("data-td-sound", "1");
        v.addEventListener("volumechange", function () {
          if (setting) return;                                   // that one was ours
          if (Date.now() - touched < 1500) rememberMute(this.muted);
        });
      }
      if (!v.muted) continue;
      var playing = !v.paused;
      setting = true;
      try { v.muted = false; if (!v.volume) v.volume = 1; } catch (e) { }
      setting = false;
      if (playing && v.paused) { try { var p = v.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
    }
  }

  var reported = "", said = "";
  setInterval(function () {
    tidySearch();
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
  var POST = /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel)\/[^/]+\/?$/;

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
  var COUNT = /^view (all )?[\d,.]* ?comments?$|^[\d,.]+ comments?$|^view comments?$/i;
  var ours = false;                                  // the click just below is this script's, not yours
  function openComments() {
    var all = document.querySelectorAll('a[role="link"], div[role="button"], button, span');
    for (var i = 0; i < all.length; i++) {
      var t = (all[i].textContent || "").trim();
      if (t.length < 40 && COUNT.test(t)) {
        ours = true;
        try { all[i].click(); } finally { setTimeout(function () { ours = false; }, 0); }
        return true;
      }
    }
    var box = document.querySelector('textarea, [contenteditable="true"]');
    if (box) { box.focus(); return true; }
    return false;
  }

  var press = null;
  window.addEventListener("pointerdown", function (e) {
    touched = Date.now();                                        // Chrome will allow sound from now on
    if (!plain(e)) { press = null; return; }
    var u = linkAt(e);
    press = { u: u, jump: u && POST.test(u.pathname) ? u.href : null, comments: isCommentGlyph(e),
              x: e.clientX, y: e.clientY, t: Date.now() };
    if (press.jump || press.comments) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener("pointerup", function (e) {
    var p = press; press = null;
    if (!p || (!p.u && !p.jump && !p.comments)) return;
    if (Math.abs(e.clientX - p.x) > 10 || Math.abs(e.clientY - p.y) > 10) return;   // a drag, not a tap
    if (Date.now() - p.t > 1200) return;                                            // a long press
    if (p.comments) { e.preventDefault(); e.stopImmediatePropagation(); openComments(); return; }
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
