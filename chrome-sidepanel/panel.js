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

var frames = document.getElementById("frames"), strip = document.getElementById("tabs");
var fix = document.getElementById("fix"), fixMsg = document.getElementById("fix-msg"), fixBtns = document.getElementById("fix-btns");
var out = document.getElementById("out"), helper = document.getElementById("helper");

/* ------------------------------------------------------------------------------------------------------
   Tabs. Chrome gives a side panel none, so the panel keeps its own: a frame per thing it is holding open,
   all of them alive, only one on show. Switching back to Instagram finds it where you left it rather than
   loading it again. The strip stays out of the way until there is a second one. */
var MAX = 5;
var tabs = [], cur = null, seq = 0;

var GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
  + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>';

function host(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; } }

// Asking for the page a frame is already pointed at has to land you back on it even when you've browsed
// deeper inside the panel (a profile, a reel, a search). Navigating the frame itself does that without
// piling up history — a cross-origin frame can still be sent somewhere, it just can't be read.
function nav(t, url) {
  t.url = url; t.live = url;
  if (t.el.getAttribute("src") === url) {
    try { t.el.contentWindow.location.replace(url); return; } catch (e) { }
    t.el.removeAttribute("src");                                 // last resort: let the assignment below load it fresh
  }
  t.el.src = url;
}

/* Instagram decides what to draw from how wide it is: below about 736px it lays out as a phone, with the
   bottom bar; above that it becomes the desktop site. Chrome gives no way to fix a side panel's width —
   that is the person's to drag — so fix the layout instead. The frame is given a width inside the phone
   range whatever the panel is, and scaled to fill it: drag the panel narrow and it shrinks to fit rather
   than cramping, drag it wide and it grows rather than turning into the desktop site. In between, which
   is where a panel normally sits, nothing is scaled at all. Only Instagram: a website or TDPlay OS in a
   tab gets the panel's real width, which is what they want. */
var PHONE_MIN = 360, PHONE_MAX = 700, WIDE = 760;
function fit(t) {
  if (!t) return;
  var w = frames.clientWidth, h = frames.clientHeight;
  if (!w || !h) return;
  if (t.kind !== "ig") {                                         // leave these at the panel's own size
    t.el.style.width = ""; t.el.style.height = ""; t.el.style.transform = "";
    return;
  }
  // A photo post keeps its comments in a column that Instagram only draws from about 736px up, so when
  // the frame asks for it that one page is laid out wide and scaled down to fit instead.
  var logical = t.wide ? WIDE : Math.min(Math.max(w, PHONE_MIN), PHONE_MAX);
  var scale = w / logical;
  t.el.style.width = logical + "px";
  t.el.style.height = (h / scale) + "px";
  t.el.style.transform = scale === 1 ? "" : "scale(" + scale + ")";
}
var settle = 0;
function fitAll() {
  tabs.forEach(fit);
  clearTimeout(settle);                                          // and once more once the drag is over,
  settle = setTimeout(function () { tabs.forEach(fit); }, 150);  // in case we measured mid-resize
}
if (window.ResizeObserver) new ResizeObserver(fitAll).observe(frames);
else window.addEventListener("resize", fitAll);

function make(kind, url, label) {
  var t = { id: ++seq, kind: kind, url: url, label: label, used: Date.now() };
  t.el = document.createElement("iframe");
  t.el.setAttribute("allow", "autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen");
  t.el.hidden = true;
  t.el.addEventListener("load", function () { watch(t); });
  frames.appendChild(t.el);

  t.chip = document.createElement("button");
  t.chip.className = "tab";
  t.chip.title = label;
  t.chip.innerHTML = (kind === "ig" ? document.getElementById("ig").innerHTML : kind === "site" ? GLOBE : "")
    + '<span class="nm"></span>';
  t.chip.querySelector(".nm").textContent = label;
  t.chip.addEventListener("click", function () { select(t); });
  var x = document.createElement("span");
  x.className = "x"; x.textContent = "\u00d7"; x.title = "Close";
  x.addEventListener("click", function (e) { e.stopPropagation(); shut(t); });
  t.chip.appendChild(x);
  strip.appendChild(t.chip);

  tabs.push(t);
  fit(t);
  if (url) ready.then(function () { nav(t, url); });
  trim();
  return t;
}

// Never more than a handful of live frames: the one least recently looked at makes way.
function trim() {
  while (tabs.length > MAX) {
    var old = tabs.filter(function (t) { return t !== cur; })
      .sort(function (a, b) { return a.used - b.used; })[0];
    if (!old) return;
    shut(old, true);
  }
}

function shut(t, quiet) {
  var i = tabs.indexOf(t);
  if (i < 0) return;
  tabs.splice(i, 1);
  t.el.remove(); t.chip.remove();
  if (cur === t) { cur = null; select(tabs[Math.min(i, tabs.length - 1)] || null); }
  else paint();
  if (!tabs.length && !quiet) select(igTab());
}

function select(t) {
  if (!t) { paint(); return; }
  cur = t; t.used = Date.now();
  fit(t);
  tabs.forEach(function (o) { o.el.hidden = o !== t; o.chip.classList.toggle("on", o === t); });
  fix.hidden = true;
  paint();
}

function paint() {
  strip.hidden = tabs.length < 2;
  var ig = cur && cur.kind === "ig" ? cur.url : null;
  [].forEach.call(document.querySelectorAll(".bar button[data-go]"), function (b) {
    b.classList.toggle("on", ig === IG + b.dataset.go);
  });
  document.getElementById("tdplay").classList.toggle("on", !!cur && cur.kind === "os");
  out.hidden = !cur || cur.kind === "os";
  if (cur && cur.kind === "site") out.title = "Open " + host(cur.url) + " in a tab";
  else if (cur) out.title = "Open this page in a tab";
  helper.hidden = helper.hidden || !cur || cur.kind !== "ig";
}

function igTab() {
  return tabs.filter(function (t) { return t.kind === "ig"; })[0] || make("ig", IG, "Instagram");
}

// an Instagram path ("", "reels/", "mitch_tdp/", "p/<id>/") — never anywhere but instagram.com
function openPath(path) {
  var u; try { u = new URL(path || "", IG); } catch (e) { return; }
  if (u.origin !== new URL(IG).origin) return;
  var t = igTab();
  select(t);
  ready.then(function () { nav(t, u.href); paint(); });
}

// A website that refuses to be framed can't go in the OS's own browser window, so TDPlay OS sends it here.
// It opens as a tab of its own rather than taking the place of whatever you were reading.
function goSite(url) {
  var u; try { u = new URL(url); } catch (e) { return; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return;
  if (toTab(u.href)) return;                     // tdplay.site: the OS's own website, out in the browser
  var same = tabs.filter(function (t) { return t.kind === "site" && t.url === u.href; })[0];
  if (same) { select(same); return; }
  select(make("site", u.href, host(u.href)));
}

// TDPlay OS's own website is not a website to show beside the OS — it is the site the OS lives on, so it
// opens as an ordinary tab. True means it has been dealt with and nothing belongs in the panel.
function toTab(url) {
  var h; try { h = new URL(url).hostname; } catch (e) { return false; }
  if (!/(^|\.)tdplay\.site$/.test(h)) return false;
  try { chrome.tabs.create({ url: url }); } catch (e) { }
  return true;
}

function goOS() {
  var t = tabs.filter(function (o) { return o.kind === "os"; })[0];
  if (t && cur === t) { select(igTab()); return; }               // pressing it again comes back
  select(t || make("os", OS, "TDPlay OS"));
}

[].forEach.call(document.querySelectorAll("button[data-go]"), function (b) {
  b.addEventListener("click", function () { openPath(b.dataset.go); });
});
document.getElementById("ig").addEventListener("click", function () { openPath(""); });
document.getElementById("tdplay").addEventListener("click", goOS);
// A frame's history is closed to us from out here, so the helper inside the page goes back on our behalf.
// Instagram's own pages have no back of their own in this layout, and the reel viewer has none at all.
function walk(which) {
  if (!cur) return;
  var origin; try { origin = new URL(cur.url).origin; } catch (e) { return; }
  var msg = {}; msg[which] = true;
  try { cur.el.contentWindow.postMessage(msg, origin); } catch (e) { }
}
document.getElementById("back").addEventListener("click", function () { walk("tdplayBack"); });
document.getElementById("fwd").addEventListener("click", function () { walk("tdplayForward"); });
document.getElementById("reload").addEventListener("click", function () { if (cur) ready.then(function () { nav(cur, cur.url); }); });
// live is where the frame has browsed to since we pointed it somewhere; recover.js reports it, because
// nothing out here can read a cross-origin frame's address.
out.addEventListener("click", function () {
  if (!cur) return;
  try { chrome.tabs.create({ url: cur.live || cur.url }); } catch (e) { }
});

// Instagram's own search box doesn't open its results inside a frame this narrow, so the panel has its
// own: it loads Instagram's real search page, which renders here like any other page of theirs.
var findRow = document.getElementById("find"), findInput = document.getElementById("q");
var searchBtn = document.getElementById("search");
function showFind(on) {
  findRow.hidden = !on;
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
// does, whatever is showing goes full screen the other way — its own window, no tabs and no address bar.
var fullBtn = document.getElementById("full");
var OUT = '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>';      // arrows pointing out: go full screen
var IN = '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>';       // arrows pointing in: come back
function fullMark(on) {
  fullBtn.classList.toggle("on", !!on);
  fullBtn.title = on ? "Leave full screen" : "Full screen";
  fullBtn.querySelector("svg").innerHTML = on ? IN : OUT;
}
function ownWindow() {
  try { chrome.windows.create({ url: (cur && cur.url) || IG, type: "popup", state: "fullscreen" }); } catch (e) { }
}
fullBtn.addEventListener("click", function () {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  var p;
  try { p = document.documentElement.requestFullscreen({ navigationUI: "hide" }); } catch (e) { p = null; }
  if (p && p.then) p.then(function () { fullMark(true); }, ownWindow); else if (!p) ownWindow();
});
document.addEventListener("fullscreenchange", function () { fullMark(!!document.fullscreenElement); });

// Instagram clicked in TDPlay OS (sw.js stores the request): a fresh one on opening, or any while open
var win = chrome.windows.getCurrent().then(function (w) { return w.id; }, function () { return null; });
function forMe(g, wid) { return g && (g.windowId == null || wid == null || g.windowId === wid); }
function asked(g) {                                   // Instagram somewhere, or a whole website
  if (g && typeof g.site === "string") goSite(g.site); else openPath(g ? g.path : "");
}

// Opening the panel starts at Home — unless TDPlay OS just asked for somewhere in particular.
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
  if (!hiddenAt || away < 300000 || !cur || cur.kind !== "ig") return;      // 5 minutes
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
var watching = false;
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
  if (msg && typeof msg.igWhere === "string") {           // where the Instagram frame has got to
    var t = tabs.filter(function (k) { return k.kind === "ig"; })[0];
    if (t) {
      try { t.live = new URL(msg.igWhere, IG).href; } catch (e) { }
      if (t.wide && t.wide !== msg.igWhere) { t.wide = null; fit(t); }    // left that post: phone again
    }
    return;
  }
  if (msg && typeof msg.igWide === "string") {            // a photo post wants its comments column
    var p = tabs.filter(function (k) { return k.kind === "ig"; })[0];
    if (p) { p.wide = msg.igWide; fit(p); }
    return;
  }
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
function watch(t) {
  if (t.kind !== "ig") return;
  setTimeout(function () {
    helper.hidden = watching || !cur || cur.kind !== "ig";
    if (!watching) console.log("TDPlay panel: no reply from inside the Instagram frame \u2014 link rescue is off here");
  }, 6000);
}

// TDPlay OS running inside this panel (the TDPlay OS button) asking for Instagram, or for a website.
window.addEventListener("message", function (e) {
  if (!e.data) return;
  if (!/^https:\/\/mircix\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(e.origin)) return;
  if (typeof e.data.tdplayTab === "string") {                       // a tab the panel can't open for itself
    var t; try { t = new URL(e.data.tdplayTab); } catch (err) { return; }
    if (t.protocol !== "https:" && t.protocol !== "http:") return;
    try { chrome.tabs.create({ url: t.href }); } catch (err) { }
    return;
  }
  if (typeof e.data.tdplaySite === "string") { goSite(e.data.tdplaySite); return; }
  if (typeof e.data.tdplayInstagram === "string") openPath(e.data.tdplayInstagram);
});
