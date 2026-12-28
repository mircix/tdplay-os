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

  var reported = "";
  setInterval(function () {
    tidySearch();
    var where = location.pathname + location.search;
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
  window.addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // let the browser's own do its thing
    var tab = e.target && e.target.closest ? e.target.closest('a[href], [role="link"], [role="button"]') : null;
    if (tab && searchTab(tab)) { try { chrome.runtime.sendMessage({ igSearch: true }); } catch (err) { } }
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("download")) return;
    var target = (a.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") return;                // meant for a tab of its own
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#") return;
    var u; try { u = new URL(href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;                // only instagram.com, and only in this frame
    if (arrived(u)) return;                                  // the page we are already on
    setTimeout(function () {
      if (arrived(u)) return;                                // Instagram's own routing got there first
      location.assign(u.href);
    }, 500);
  }, true);
})();
