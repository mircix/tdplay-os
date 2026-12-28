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

  var reported = "";
  setInterval(function () {
    var where = location.pathname + location.search;
    if (!missing()) { reported = ""; return; }           // fine again — a later failure here is worth reporting
    if (reported === where) return;                          // already told the panel about this one
    reported = where;
    try { chrome.runtime.sendMessage({ igError: where }); } catch (e) { }
  }, 700);

  /* Instagram's own links often lead nowhere in here. In a frame it is a third-party to itself, so some of
     what its app keeps between pages is cut off from it, and the handler that should carry you to a profile
     cancels the click and then gives up — a tap on a name in Reels or in search results does nothing at all.
     The link itself is sound, so: watch every click, and when the page hasn't moved a moment later, follow
     the link ourselves. When Instagram does handle it, this notices and stays out of the way. */
  document.addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // let the browser's own do its thing
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("download")) return;
    var target = (a.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") return;                // meant for a tab of its own
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#") return;
    var u; try { u = new URL(href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;                // only instagram.com, and only in this frame
    if (u.href === location.href) return;                    // the page we are already on
    var from = location.href;
    setTimeout(function () {
      if (location.href !== from) return;                    // Instagram's own routing got there first
      location.assign(u.href);
    }, 500);
  }, true);
})();
