/* TDPlay OS — Instagram side panel: the toolbar button opens the panel, and so does Instagram in TDPlay OS.
   The panel's own framing rule lives in panel.js; the one for websites inside TDPlay OS lives here, because
   it has to follow the OS's tab and only exists while such a tab is open. */
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(function () { });

// "Show Instagram": from bridge.js in a TDPlay OS page (the usual way — a click there still counts as one
// here, which is what lets the panel open), or straight from the page itself where that is allowed.
function show(msg, sender, reply) {
  if (!msg) return false;
  // A ping answers with enough to tell what is actually installed and whether the helper inside the
  // Instagram frame is reporting in — otherwise both can only be guessed at from the outside.
  if (msg.ping) {
    chrome.storage.session.get("helper").then(function (r) {
      if (reply) reply({ ok: true, version: chrome.runtime.getManifest().version, helper: r.helper || null });
    }, function () { if (reply) reply({ ok: true, version: chrome.runtime.getManifest().version, helper: null }); });
    return true;
  }
  if (msg.options) { chrome.runtime.openOptionsPage(); if (reply) reply({ ok: true }); return false; }
  if (typeof msg.tab === "string") return tab_(msg.tab, reply);
  // tdplay.site is TDPlay OS's own website: wherever the ask came from, it belongs in a tab of the browser
  // and not in the panel, which exists to show what a tab of the OS can't.
  if (typeof msg.site === "string" && own(msg.site)) return tab_(msg.site, reply);
  if (typeof msg.site === "string" || typeof msg.instagram === "string") return open_(msg, sender, reply);
  return false;
}
function own(url) {
  try { return /(^|\.)tdplay\.site$/.test(new URL(url).hostname); } catch (e) { return false; }
}
// A tab of the browser itself — a page inside the panel has no other way to make one.
function tab_(url, reply) {
  var u; try { u = new URL(url); } catch (e) { if (reply) reply({ ok: false }); return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") { if (reply) reply({ ok: false }); return false; }
  chrome.tabs.create({ url: u.href }).then(
    function () { if (reply) reply({ ok: true }); },
    function (e) { console.error("TDPlay OS: couldn't open a tab", e); if (reply) reply({ ok: false, error: e.message }); });
  return true;
}
function open_(msg, sender, reply) {
  var windowId = sender && sender.tab ? sender.tab.windowId : null;   // no tab: TDPlay OS inside the panel, already open
  // first thing, while the click still counts
  var opened = windowId == null ? Promise.resolve() : chrome.sidePanel.open({ windowId: windowId });
  var go = { windowId: windowId, at: Date.now() };
  if (typeof msg.site === "string") go.site = msg.site; else go.path = msg.instagram;
  chrome.storage.session.set({ go: go });                             // the panel picks it up
  opened.then(function () { if (reply) reply({ ok: true }); },
              function (e) { console.error("Instagram side panel: couldn't open", e); if (reply) reply({ ok: false, error: e.message }); });
  return true;                                                        // reply comes later
}
chrome.runtime.onMessage.addListener(show);
chrome.runtime.onMessageExternal.addListener(show);

// recover.js says hello from inside every Instagram page it reaches. Noting the last one is what lets a
// ping answer "yes, Chrome runs the helper in there" — a frame with no tab of its own is the panel's.
chrome.runtime.onMessage.addListener(function (msg, sender) {
  if (!msg || !msg.igAlive) return false;
  chrome.storage.session.set({
    helper: { at: Date.now(), path: msg.igAlive, inPanel: !(sender && sender.tab) }
  });
  return false;
});

/* ------------------------------------------------------------------------------------------------------
   Artist websites inside TDPlay OS.

   Half the artist websites send X-Frame-Options or a CSP frame-ancestors header, so Chrome refuses to draw
   them in the OS's Artist Websites window and the OS has to throw them out to a tab. Lifting that is the
   same trick the panel uses for Instagram, with two differences: the frames live in an ordinary tab, so the
   rule is pinned to the tabs TDPlay OS is actually open in; and the pages belong to anyone, so Chrome wants
   access to all sites before it will let us touch their headers. That access is optional and asked for on
   the options page — until it is granted this rule does nothing at all. */
var UNFRAME = 3, PANEL_ANY = 4;
var SITES = { origins: ["http://*/*", "https://*/*"] };
var STRIP = ["x-frame-options", "frame-options", "content-security-policy", "content-security-policy-report-only",
  "cross-origin-opener-policy", "cross-origin-embedder-policy", "cross-origin-resource-policy"];

var ports = new Set();          // one per TDPlay OS frame that is open right now
var tabs = new Map();           // tab id → how many of its frames are TDPlay OS

function allowed() {
  return chrome.permissions.contains(SITES).catch(function () { return false; });
}

// The rule is rebuilt from scratch every time, so it always names exactly the tabs that have TDPlay OS in
// them. No tabs, or no permission, and there is no rule at all.
function rebuild() {
  return allowed().then(function (ok) {
    var ids = Array.from(tabs.keys());
    var strip = {
      type: "modifyHeaders",
      responseHeaders: STRIP.map(function (h) { return { header: h, operation: "remove" }; })
    };
    var add = [];
    if (ok && ids.length) add.push({ id: UNFRAME, priority: 1, action: strip, condition: { resourceTypes: ["sub_frame"], tabIds: ids } });
    // and the side panel, where TDPlay OS sends the sites its own window can't draw. -1 is TAB_ID_NONE:
    // a frame belonging to no tab, which in this extension means the panel and nothing else.
    if (ok) add.push({ id: PANEL_ANY, priority: 1, action: strip, condition: { resourceTypes: ["sub_frame"], tabIds: [-1] } });
    return chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [UNFRAME, PANEL_ANY], addRules: add })
      .then(function () { return helperIn(ok); })
      .then(function () { return ok; });
  }).catch(function (e) {
    console.error("TDPlay OS: couldn't set the framing rule", e);
    return false;
  });
}

// inframe.js can only be put into other people's pages once there is permission for them, so it comes and
// goes with it. It decides for itself whether the page it landed in belongs to the panel.
function helperIn(ok) {
  var want = {
    id: "inframe",
    js: ["inframe.js"],
    matches: ["http://*/*", "https://*/*"],
    excludeMatches: ["https://tdplay.site/*", "https://*.tdplay.site/*"],   // the manifest has those
    allFrames: true,
    runAt: "document_start"
  };
  return chrome.scripting.getRegisteredContentScripts({ ids: ["inframe"] }).then(function (have) {
    if (ok && !have.length) return chrome.scripting.registerContentScripts([want]);
    if (!ok && have.length) return chrome.scripting.unregisterContentScripts({ ids: ["inframe"] });
  }).catch(function (e) { console.error("TDPlay OS: couldn't set up the in-frame helper", e); });
}

function tell(ok) {
  ports.forEach(function (p) { try { p.postMessage({ unframe: !!ok }); } catch (e) { } });
}

chrome.runtime.onConnect.addListener(function (port) {
  if (port.name !== "tdplay-os") return;
  var tabId = port.sender && port.sender.tab ? port.sender.tab.id : null;
  ports.add(port);
  if (tabId != null) tabs.set(tabId, (tabs.get(tabId) || 0) + 1);
  // The frame going away — closed, or navigated somewhere that isn't TDPlay OS — takes its tab off the rule.
  port.onDisconnect.addListener(function () {
    ports.delete(port);
    if (tabId != null) {
      var n = (tabs.get(tabId) || 1) - 1;
      if (n > 0) tabs.set(tabId, n); else tabs.delete(tabId);
    }
    rebuild();
  });
  rebuild().then(function (ok) { try { port.postMessage({ unframe: !!ok }); } catch (e) { } });
});

chrome.permissions.onAdded.addListener(function () { rebuild().then(tell); });
chrome.permissions.onRemoved.addListener(function () { rebuild().then(tell); });
