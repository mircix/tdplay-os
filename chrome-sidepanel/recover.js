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

  var reported = "", said = "";
  setInterval(function () {
    tidySearch();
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

  // Like and repost happen where they are, so they work. Comments ask the app for a layer over the page,
  // and that layer never arrives in here — the press does nothing at all. Instagram keeps the same thing
  // at /p/<id>/comments/, a page of its own, so that is where the button goes.
  function commentsPage(e) {
    if (!POST.test(location.pathname)) return null;                 // only on a post's own page
    if (!e.target || !e.target.closest) return null;
    // the press lands on the glyph, or on the button around it — look both ways
    var el = e.target.closest('[aria-label="Comment" i]');
    if (!el) {
      var btn = e.target.closest('[role="button"], button');
      el = btn && btn.querySelector('[aria-label="Comment" i]');
    }
    if (!el) return null;
    return location.origin + location.pathname.replace(/\/?$/, "/") + "comments/";
  }

  var press = null;
  window.addEventListener("pointerdown", function (e) {
    if (!plain(e)) { press = null; return; }
    var u = linkAt(e), jump = u && POST.test(u.pathname) ? u.href : commentsPage(e);
    press = { u: u, jump: jump, x: e.clientX, y: e.clientY, t: Date.now() };
    if (jump) { e.preventDefault(); e.stopImmediatePropagation(); }   // before Instagram's app can answer
  }, true);
  window.addEventListener("pointerup", function (e) {
    var p = press; press = null;
    if (!p || (!p.u && !p.jump)) return;
    if (Math.abs(e.clientX - p.x) > 10 || Math.abs(e.clientY - p.y) > 10) return;   // a drag, not a tap
    if (Date.now() - p.t > 1200) return;                                            // a long press
    if (p.jump) { e.preventDefault(); e.stopImmediatePropagation(); location.assign(p.jump); return; }
    rescue(p.u);
  }, true);
  window.addEventListener("pointercancel", function () { press = null; }, true);

  window.addEventListener("click", function (e) {
    if (!plain(e)) return;                                      // let the browser's own do its thing
    var tab = e.target && e.target.closest ? e.target.closest('a[href], [role="link"], [role="button"]') : null;
    if (tab && searchTab(tab)) { try { chrome.runtime.sendMessage({ igSearch: true }); } catch (err) { } }
    rescue(linkAt(e));
  }, true);
})();
