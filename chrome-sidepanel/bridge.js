/* Runs inside TDPlay OS's own pages. Three jobs:
   - mark the page, so the OS knows the panel is installed without having to know the extension's id;
   - relay "open Instagram" to the extension from inside the click that asked for it, because Chrome only
     opens a side panel while a click is still being handled. A DOM event keeps that; a postMessage wouldn't;
   - hold a line open to the extension, which is how it knows this tab has TDPlay OS in it and may show
     websites that refuse to be framed. The line closing is also how it knows the OS has gone. */
(function () {
  var root = document.documentElement;
  if (!root) return;
  root.setAttribute("data-tdplay-panel", chrome.runtime.id);

  document.addEventListener("tdplay-panel", function (e) {
    var path = root.getAttribute("data-tdplay-path");           // plain DOM: no reading across worlds
    if (path == null && e && typeof e.detail === "string") path = e.detail;
    try { chrome.runtime.sendMessage({ instagram: path || "" }); } catch (err) { }
  }, true);

  document.addEventListener("tdplay-site", function () {
    var url = root.getAttribute("data-tdplay-site");
    if (url) { try { chrome.runtime.sendMessage({ site: url }); } catch (err) { } }
  }, true);

  // "Set this up for me" in the OS: the extension's own options page is the only place Chrome will take
  // the answer, since it alone may ask for a permission.
  document.addEventListener("tdplay-options", function () {
    try { chrome.runtime.sendMessage({ options: true }); } catch (err) { }
  }, true);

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

  function mark(on) {
    root.setAttribute("data-tdplay-unframe", on ? "1" : "0");
    try { root.dispatchEvent(new CustomEvent("tdplay-unframe", { bubbles: true })); } catch (e) { }
  }
  // Chrome stops the extension's worker when it is idle, which drops this line; reopening it costs nothing
  // and starts the worker again, so the tab never quietly falls off the rule.
  function hold() {
    var port;
    try { port = chrome.runtime.connect({ name: "tdplay-os" }); } catch (e) { return; }
    port.onMessage.addListener(function (m) { if (m && typeof m.unframe === "boolean") mark(m.unframe); });
    port.onDisconnect.addListener(function () { setTimeout(hold, 1000); });
  }
  hold();
})();
