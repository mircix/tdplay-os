var f = document.getElementById("f");
var IG = "https://www.instagram.com/", OS = "https://mircix.github.io/tdplay-os/?embed=1";

// Instagram refuses to be framed (X-Frame-Options / CSP frame-ancestors). Lift that only for frames that
// belong to no tab — this panel's — so instagram.com stays unframeable on every website. Session rules
// vanish on browser restart and extension reload, so the panel (re)adds it before loading anything.
var FRAMEABLE = {
  id: 1,
  priority: 1,
  action: {
    type: "modifyHeaders",
    responseHeaders: ["x-frame-options", "frame-options", "content-security-policy", "content-security-policy-report-only",
      "cross-origin-opener-policy", "cross-origin-embedder-policy", "cross-origin-resource-policy"]
      .map(function (h) { return { header: h, operation: "remove" }; })
  },
  condition: { requestDomains: ["instagram.com"], resourceTypes: ["sub_frame"], tabIds: [-1] }   // -1 = chrome.tabs.TAB_ID_NONE
};
// Instagram also answers a *framed* request differently from a tab's: its "Sorry, this page isn't
// available" screen, which is why its own in-page links work and our load of the same address doesn't.
// So the panel's requests say what they are to the person reading them — a normal visit to instagram.com.
var ASNAV = {
  id: 2,
  priority: 1,
  action: {
    type: "modifyHeaders",
    requestHeaders: [
      { header: "referer", operation: "set", value: IG },
      { header: "sec-fetch-site", operation: "set", value: "same-origin" },
      { header: "sec-fetch-dest", operation: "set", value: "document" },
      { header: "sec-fetch-mode", operation: "set", value: "navigate" },
      { header: "sec-fetch-user", operation: "set", value: "?1" }
    ]
  },
  condition: { requestDomains: ["instagram.com"], resourceTypes: ["sub_frame"], tabIds: [-1] }
};
function rule(r, what) {
  return chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [r.id], addRules: [r] })
    .catch(function (e) { console.error("Instagram side panel: couldn't add the " + what + " rule", e); });
}
// separately, so one being refused can't take the other down with it
var ready = Promise.all([rule(FRAMEABLE, "framing"), rule(ASNAV, "navigation")]);

// Asking for the page the frame is already pointed at has to land you back on it even when you've browsed
// deeper inside the panel (a profile, a reel, a search). Navigating the frame itself does that without
// piling up history — a cross-origin frame can still be sent somewhere, it just can't be read.
function nav(url) {
  if (f.getAttribute("src") === url) {
    try { f.contentWindow.location.replace(url); return; } catch (e) { }
    f.removeAttribute("src");                                   // last resort: let the assignment below load it fresh
  }
  f.src = url;
}

var fix = document.getElementById("fix"), fixMsg = document.getElementById("fix-msg"), fixBtns = document.getElementById("fix-btns");

var out = document.getElementById("out"), site = "";

// A website that refuses to be framed can't go in the OS's own browser window, so TDPlay OS sends it
// here instead. The rule that lets it render lives in sw.js, with the permission it depends on.
function goSite(url) {
  var u; try { u = new URL(url); } catch (e) { return; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return;
  site = u.href;
  fix.hidden = true;
  ready.then(function () { nav(u.href); });
  [].forEach.call(document.querySelectorAll(".bar button[data-go]"), function (b) { b.classList.remove("on"); });
  document.getElementById("tdplay").classList.remove("on");
  out.hidden = false;
  out.title = "Open " + u.hostname + " in a tab";
}
out.addEventListener("click", function () { try { chrome.tabs.create({ url: site }); } catch (e) { } });

function go(url, btn) {
  site = ""; out.hidden = true;
  fix.hidden = true;
  ready.then(function () { nav(url); });
  [].forEach.call(document.querySelectorAll(".bar button[data-go]"), function (b) { b.classList.toggle("on", b === btn); });
  document.getElementById("tdplay").classList.toggle("on", url === OS);
}
// an Instagram path ("", "reels/", "mitch_tdp/", "p/<id>/") — never anywhere but instagram.com
function openPath(path) {
  var u; try { u = new URL(path || "", IG); } catch (e) { return; }
  if (u.origin !== new URL(IG).origin) return;
  var btn = [].filter.call(document.querySelectorAll(".bar button[data-go]"), function (b) { return IG + b.dataset.go === u.href; })[0] || null;
  go(u.href, btn);
}
[].forEach.call(document.querySelectorAll("button[data-go]"), function (b) {
  b.addEventListener("click", function () { go(IG + b.dataset.go, b); });
});
document.getElementById("ig").addEventListener("click", function () { openPath(""); });

// Instagram's own search box doesn't open its results inside a frame this narrow, so the panel has its
// own: it loads Instagram's real search page, which renders here like any other page of theirs.
var findRow = document.getElementById("find"), findInput = document.getElementById("q");
var searchBtn = document.getElementById("search");
function showFind(on) {
  findRow.hidden = !on;
  document.body.classList.toggle("finding", !!on);
  searchBtn.classList.toggle("on", !!on);
  if (on) { findInput.focus(); findInput.select(); }
}
// "@someone" goes straight to that profile, and so does a pasted instagram.com address — a way in that
// doesn't depend on Instagram's own result list letting you click through.
var HANDLE = /^@([A-Za-z0-9._]{1,30})\/?$/;
function runFind() {
  var q = findInput.value.trim();
  if (!q) return;
  var h = HANDLE.exec(q);
  if (h) { openPath(h[1] + "/"); return; }
  if (/^(https?:\/\/)?([a-z0-9-]+\.)?instagram\.com\//i.test(q)) {
    var u; try { u = new URL(/^https?:/i.test(q) ? q : "https://" + q); } catch (e) { u = null; }
    if (u) { openPath(u.pathname.replace(/^\//, "") + u.search); return; }
  }
  openPath("explore/search/keyword/?q=" + encodeURIComponent(q));
}
searchBtn.addEventListener("click", function () { showFind(findRow.hidden); });
document.getElementById("go").addEventListener("click", runFind);
findInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter") { e.preventDefault(); runFind(); }
  else if (e.key === "Escape") { showFind(false); }
});


// Full screen. A side panel is browser furniture, so the Fullscreen API may refuse it outright; when it
// does, Instagram goes full screen the other way — its own window, no tabs and no address bar.
var fullBtn = document.getElementById("full");
var OUT = '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>';      // arrows pointing out: go full screen
var IN = '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>';       // arrows pointing in: come back
function fullMark(on) {
  fullBtn.classList.toggle("on", !!on);
  fullBtn.title = on ? "Leave full screen" : "Full screen";
  fullBtn.querySelector("svg").innerHTML = on ? IN : OUT;
}
function ownWindow() {
  var url = f.getAttribute("src") || IG;
  if (url.indexOf("tdplay-os") > -1) url = OS;                       // whichever the panel is showing
  try { chrome.windows.create({ url: url, type: "popup", state: "fullscreen" }); } catch (e) { }
}
fullBtn.addEventListener("click", function () {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  var p;
  try { p = document.documentElement.requestFullscreen({ navigationUI: "hide" }); } catch (e) { p = null; }
  if (p && p.then) p.then(function () { fullMark(true); }, ownWindow); else if (!p) ownWindow();
});
document.addEventListener("fullscreenchange", function () { fullMark(!!document.fullscreenElement); });

document.getElementById("reload").addEventListener("click", function () { nav(f.getAttribute("src") || IG); });
document.getElementById("tdplay").addEventListener("click", function () {
  go((f.getAttribute("src") || "").indexOf("tdplay-os") > -1 ? IG : OS, null);
});

// Instagram clicked in TDPlay OS (sw.js stores the request): a fresh one on opening, or any while open
var win = chrome.windows.getCurrent().then(function (w) { return w.id; }, function () { return null; });
function forMe(g, wid) { return g && (g.windowId == null || wid == null || g.windowId === wid); }
function onTDPlayOS() { return (f.getAttribute("src") || "").indexOf("tdplay-os") > -1; }

// Opening the panel starts at Home — unless TDPlay OS just asked for somewhere in particular.
function asked(g) {                                   // Instagram somewhere, or a whole website
  if (g && typeof g.site === "string") goSite(g.site); else openPath(g ? g.path : "");
}
function opened() {
  Promise.all([win, chrome.storage.session.get("go")]).then(function (r) {
    var g = r[1].go;
    if (forMe(g, r[0]) && Date.now() - g.at < 10000) asked(g); else openPath("");
  });
}
opened();

// Chrome usually rebuilds this page each time the panel opens, which runs the line above. When it keeps the
// page instead, the panel comes back exactly where it was left — three profiles deep from last time. So treat
// coming back after a long while away as a fresh open too; a quick switch away and back keeps your place.
var hiddenAt = 0;
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible") { hiddenAt = Date.now(); return; }
  var away = Date.now() - hiddenAt;
  if (!hiddenAt || away < 300000 || onTDPlayOS()) return;      // 5 minutes
  hiddenAt = 0;
  opened();
});
chrome.storage.onChanged.addListener(function (ch, area) {
  if (area !== "session" || !ch.go || !ch.go.newValue) return;
  win.then(function (wid) { if (forMe(ch.go.newValue, wid)) asked(ch.go.newValue); });
});

// recover.js reports from inside the frame when Instagram's app lands on "Sorry, this page isn't available"
// — which it does to pages that are perfectly fine, including a tap in its own bottom bar. A real load of the
// same address renders it, so do that once; if the same page comes back wrong, say so instead of looping.
var retried = {};
function fixBar(where) {
  fixMsg.textContent = "Instagram keeps showing its \u201cpage isn\u2019t available\u201d screen for this one. ";
  fixBtns.hidden = false;
  fix.hidden = false;
  document.getElementById("fix-reload").onclick = function () { retried[where] = 0; openPath(where); };
  document.getElementById("fix-tab").onclick = function () {
    try { chrome.tabs.create({ url: new URL(where, IG).href }); } catch (e) { }
    fix.hidden = true;
  };
}
var watching = false, helper = document.getElementById("helper");
helper.addEventListener("click", function () {
  fixMsg.textContent = "Chrome isn\u2019t running this extension\u2019s helper inside the Instagram frame, so links Instagram "
    + "swallows can\u2019t be rescued and its \u201cpage isn\u2019t available\u201d screen can\u2019t be reloaded for you. "
    + "Type \u0040someone in \u2318 to reach a profile.";
  fixBtns.hidden = true;
  fix.hidden = false;
  setTimeout(function () { fix.hidden = true; }, 12000);
});
chrome.runtime.onMessage.addListener(function (msg) {
  if (msg && msg.igSearch) { showFind(true); return; }    // search pressed in Instagram's own bottom bar
  if (msg && msg.igAlive) { watching = true; helper.hidden = true; console.log("TDPlay panel: the Instagram frame is being watched (" + msg.igAlive + ")"); return; }
  if (!msg || typeof msg.igError !== "string") return;
  var where = msg.igError, now = Date.now();
  if (retried[where] && now - retried[where] < 60000) { fixBar(where); return; }
  retried[where] = now;
  openPath(where);
});

// If nothing inside the frame ever reports in, Chrome isn't running recover.js there: nothing can notice
// Instagram's not-available screen, and nothing can follow a link its app drops. There's no fixing that
// from out here, so say which it is — an amber dot in the bar, and the whole story when you press it.
f.addEventListener("load", function () {
  setTimeout(function () {
    if (!/instagram\.com/.test(f.getAttribute("src") || "")) return;
    helper.hidden = watching;
    if (!watching) console.log("TDPlay panel: no reply from inside the Instagram frame \u2014 link rescue is off here");
  }, 6000);
});

// TDPlay OS running inside this panel (the TDPlay OS button) asking to switch back to Instagram.
window.addEventListener("message", function (e) {
  if (!e.data) return;
  if (!/^https:\/\/mircix\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(e.origin)) return;
  if (typeof e.data.tdplaySite === "string") { goSite(e.data.tdplaySite); return; }
  if (typeof e.data.tdplayInstagram === "string") openPath(e.data.tdplayInstagram);
});
