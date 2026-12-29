/* TDPlay OS — shared helpers, event bus, storage, icons */
window.TD = window.TD || {};
(function (TD) {
  "use strict";

  TD.VERSION = "1.0.0";
  TD.SITE = "https://tdplay.site";
  TD.DATA_URL = "https://mircix.github.io/tdplay-search/data.json";
  TD.SEARCH_URL = "https://mircix.github.io/tdplay-search/";
  TD.embedded = (function () { try { return window.top !== window.self; } catch (e) { return true; } })();   // running inside tdplay.site
  TD.standaloneUrl = function () { return location.origin + location.pathname.replace(/index\.html$/, ""); };

  // ---------------------------------------------------------------- dom
  TD.h = function (tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style") el.style.cssText = v;
      else if (k.indexOf("on") === 0 && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else el.setAttribute(k, v === true ? "" : v);
    });
    if (children != null) (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  };
  TD.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  TD.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  TD.svg = function (paths, attrs) {
    var a = Object.assign({ viewBox: "0 0 24 24" }, attrs || {});
    var s = '<svg xmlns="http://www.w3.org/2000/svg"';
    Object.keys(a).forEach(function (k) { s += " " + k + '="' + a[k] + '"'; });
    return s + ">" + paths + "</svg>";
  };

  // ---------------------------------------------------------------- text
  var TRANSLIT = { "ø": "o", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "æ": "ae", "œ": "oe", "ß": "ss", "ı": "i", "ħ": "h", "ŧ": "t" };
  function stripMarks(s) { try { return s.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) { return s; } }
  TD.norm = function (s) {
    s = stripMarks(String(s || "").toLowerCase());
    s = s.replace(/[øłđðþæœßıħŧ]/g, function (c) { return TRANSLIT[c] || c; });
    return s.replace(/[‘’ʼ]/g, "'").replace(/[^\p{L}\p{N}'&+#]+/gu, " ").replace(/\s+/g, " ").trim();
  };
  TD.tokens = function (q) { return TD.norm(q).split(" ").filter(Boolean); };
  TD.foldKeepLength = function (text) {
    var out = "";
    for (var i = 0; i < text.length; i++) {
      var c = stripMarks(text[i].toLowerCase()); c = TRANSLIT[c] || c;
      out += c ? c[0] : text[i].toLowerCase();
    }
    return out;
  };
  TD.highlight = function (text, toks) {
    if (!toks || !toks.length) return TD.esc(text);
    var lower = TD.foldKeepLength(String(text)), ranges = [];
    toks.forEach(function (t) {
      var from = 0, idx;
      while (t.length >= 2 && (idx = lower.indexOf(t, from)) !== -1) { ranges.push([idx, idx + t.length]); from = idx + t.length; }
    });
    if (!ranges.length) return TD.esc(text);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var out = "", pos = 0;
    ranges.forEach(function (r) { if (r[0] < pos) return; out += TD.esc(text.slice(pos, r[0])) + "<mark>" + TD.esc(text.slice(r[0], r[1])) + "</mark>"; pos = r[1]; });
    return out + TD.esc(text.slice(pos));
  };
  TD.splitCaption = function (caption) {
    // "Artist - Title (Official Video)" -> {artist, title}
    var c = String(caption || ""), seps = [" - ", " – ", " — ", " | "];
    for (var i = 0; i < seps.length; i++) {
      var p = c.indexOf(seps[i]);
      if (p > 0 && p <= 45) return { artist: c.slice(0, p).trim(), title: c.slice(p + seps[i].length).trim() };
    }
    return { artist: "", title: c };
  };
  TD.cleanTitle = function (t) {
    return String(t || "").replace(/\s*[\(\[]\s*(official|offical)[^\)\]]*[\)\]]\s*/ig, " ").replace(/\s*\|\s*official.*$/i, "").replace(/\s{2,}/g, " ").trim();
  };
  TD.domain = function (url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  };
  TD.favicon = function (url, size) {
    var d = TD.domain(url); if (!d) return "";
    return "https://www.google.com/s2/favicons?sz=" + (size || 64) + "&domain=" + encodeURIComponent(d);
  };
  TD.thumb = function (it, big) {
    if (it.yt) return "https://i.ytimg.com/vi/" + it.yt + "/" + (big ? "hqdefault" : "mqdefault") + ".jpg";
    if (it.thumb) return it.thumb.indexOf("sp:") === 0 ? "https://i.scdn.co/image/" + it.thumb.slice(3) : it.thumb;
    return "";
  };
  TD.fmtTime = function (ms) {
    var s = Math.max(0, Math.floor((ms || 0) / 1000)), m = Math.floor(s / 60); s = s % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  };
  TD.plural = function (n, w) { return n + " " + w + (n === 1 ? "" : "s"); };
  TD.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  TD.pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  TD.debounce = function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; };
  TD.isMobile = function () { return window.innerWidth <= 720; };
  TD.spotifyUri = function (url) {
    var m = /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist)\/([A-Za-z0-9]+)/.exec(url || "");
    return m ? "spotify:" + m[1] + ":" + m[2] : "";
  };
  TD.spotifyEmbed = function (url) {
    var m = /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist)\/([A-Za-z0-9]+)/.exec(url || "");
    return m ? "https://open.spotify.com/embed/" + m[1] + "/" + m[2] + "?utm_source=generator&theme=0" : "";
  };
  TD.appleEmbed = function (url) {
    if (!url) return "";
    var u = url.replace(/^https?:\/\/music\.apple\.com\//, "https://embed.music.apple.com/").replace(/[?&]ls=1(?=&|$)/, "");
    u = u.replace(/[?&]theme=[a-z]+/, "");
    return u + (u.indexOf("?") === -1 ? "?" : "&") + "theme=dark";        // Apple's embed honours theme=dark
  };

  // A phone-shaped popup window (real site, no toolbar) — used for Instagram, which refuses to load inside other pages.
  var phoneWin = null, phoneWatch = null, phoneTookFs = false;
  // The pop-up can end up behind the OS (macOS switches spaces when full screen ends), so keep raising it.
  function raisePhone() { try { if (phoneWin && !phoneWin.closed) phoneWin.focus(); } catch (e) { } }
  function watchPhone() {
    clearInterval(phoneWatch);
    phoneWatch = setInterval(function () {
      if (phoneWin && !phoneWin.closed) return;
      clearInterval(phoneWatch); phoneWatch = null; phoneWin = null;
      if (phoneTookFs) { phoneTookFs = false; TD.restoreFullscreen(); }
    }, 600);
  }
  // Full screen can only be re-entered from a gesture, so the next click or key press in the OS does it.
  TD.restoreFullscreen = function () {
    if (document.fullscreenElement || !document.fullscreenEnabled) return;
    var go = function () {
      document.removeEventListener("pointerdown", go, true); document.removeEventListener("keydown", go, true);
      var p = document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen({ navigationUI: "hide" }) : null;
      if (p && p.catch) p.catch(function () { });
    };
    document.addEventListener("pointerdown", go, true);
    document.addEventListener("keydown", go, true);
    TD.notify("Back to TDPlay OS", "Click anywhere to return to full screen.", { ms: 4500 });
  };
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement) setTimeout(raisePhone, 250);      // bring Instagram back to the front
  });

  // ---------------------------------------------- Instagram in Chrome's side panel (chrome-sidepanel/)
  // instagram.com refuses to be framed, which no website can override, so the real site can only live in a
  // pop-up window — or, with the small TDPlay OS extension, docked in Chrome's side panel beside the OS.
  // The extension marks this page and relays the click (bridge.js); it also answers { ping } by id, which is
  // the older path and stays for the Web Store build (TD_CONFIG.sidePanelIds) in case the mark is missing.
  var IGURL = "https://www.instagram.com/";
  var SP_DEV = "dpaaikokdleaploelohifmeggbpaddcc";            // the unpacked build in chrome-sidepanel/
  function spIds() {
    var c = (window.TD_CONFIG && TD_CONFIG.sidePanelIds) || [];
    return c.concat(c.indexOf(SP_DEV) > -1 ? [] : [SP_DEV]);
  }
  function spStore() { return (window.TD_CONFIG && TD_CONFIG.sidePanelStoreUrl) || ""; }
  function canTalk() { return !!(window.chrome && chrome.runtime && chrome.runtime.sendMessage); }
  function spSend(id, msg, cb) {
    try { chrome.runtime.sendMessage(id, msg, function (r) { cb(chrome.runtime.lastError ? null : r); }); }
    catch (e) { cb(null); }                                   // not Chrome, or no extension talks to this page
  }
  var spId = null;                                            // the id that answered
  // The extension marks TDPlay OS's own pages (bridge.js), which beats knowing its id: the unpacked build,
  // the Web Store one and anything in between all mark the page the same way.
  function bridged() { try { return document.documentElement.hasAttribute("data-tdplay-panel"); } catch (e) { return false; } }
  // TDPlay OS can be running *in* the panel (its own TDPlay OS button). The panel is then the frame above
  // this one, so it is asked directly \u2014 from in there the extension can't be reached any other way.
  function panelParent() {
    try {
      var a = location.ancestorOrigins;
      if (a && a.length && /^chrome-extension:/.test(a[a.length - 1])) return a[a.length - 1];
    } catch (e) { }
    var m = /^(chrome-extension:\/\/[a-p]+)\//.exec(document.referrer || "");
    return m ? m[1] : null;
  }
  TD.sidePanel = bridged() || !!panelParent();                // true once the extension is there

  // Ask every candidate id whether the extension is installed. Cheap, and the only way to notice an install.
  TD.sidePanelDetect = function (cb) {
    if (bridged() || panelParent()) { TD.sidePanel = true; if (cb) cb(true); return; }
    if (!canTalk()) { if (cb) cb(false); return; }
    var ids = spIds(), left = ids.length, found = false;
    ids.forEach(function (id) {
      spSend(id, { ping: 1 }, function (r) {
        if (r && r.ok && !found) {
          found = true; spId = id;
          if (!TD.sidePanel) { TD.sidePanel = true; if (TD.bus) TD.bus.emit("sidepanel", true); }
        }
        if (!--left && cb) cb(found);
      });
    });
  };
  TD.sidePanelDetect();                                       // the mark is there from the start; a ping takes a moment

  // Worth offering the one-time install? A Chromium browser on a computer, not installed, not refused.
  function chromium() { var ua = navigator.userAgent; return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Mobile|Android/.test(ua); }
  // Not canTalk(): chrome.runtime only exists on this page once some extension has said it may, so requiring
  // it would hide the install card from exactly the people who haven't installed anything yet.
  TD.sidePanelInstallable = function () {
    return !!(chromium() && !TD.sidePanel && !TD.isMobile() && !TD.store.get("sidePanelNo", false));
  };

  TD.openSidePanel = function (path) {                        // "" | "reels/" | "mitch_tdp/" | "p/<id>/"
    path = path || "";
    var parentPanel = panelParent();                          // already in the panel: just tell it where to go
    if (parentPanel) { try { parent.postMessage({ tdplayInstagram: path }, parentPanel); return true; } catch (e) { } }
    // The bridge is listening in this very click, which is the only moment Chrome will open a side panel.
    if (bridged()) {
      var root = document.documentElement;
      root.setAttribute("data-tdplay-path", path);
      root.dispatchEvent(new CustomEvent("tdplay-panel", { detail: path, bubbles: true }));
      return true;
    }
    if (!TD.sidePanel || !spId) return false;
    // Full screen stays as it is: the side panel sits beside a window the browser itself put full screen,
    // and leaving it for Instagram was worse than the panel being briefly out of sight.
    spSend(spId, { instagram: path }, function (r) {
      if (!r || !r.ok) TD.notify("Instagram side panel", "Chrome didn't open it \u2014 click the TDPlay OS button in the toolbar.", { icon: TD.icons.instagram, ms: 5000 });
    });
    return true;
  };

  // "Install Instagram to continue": the one-time install. No website can install an extension by itself \u2014
  // the browser asks the visitor to confirm, always \u2014 so the card walks them through it, notices when it
  // lands, and opens Instagram straight after.
  var HELP = "https://github.com/mircix/tdplay-os/tree/main/chrome-sidepanel";
  var spCard = null;
  TD.sidePanelSetup = function (path, installed) {
    if (spCard && spCard.isConnected) return spCard;
    spCard = null;                                            // the last one is gone from the page
    path = path || "";
    var icon = TD.h("div", { "class": "dialog-icon", html: TD.icons.instagram });
    var title = TD.h("div", { "class": "dialog-title" });
    var body = TD.h("div", { "class": "dialog-body" });
    var btns = TD.h("div", { "class": "dialog-btns" });
    var neverEl = TD.h("input", { type: "checkbox" });
    var never = TD.h("label", { "class": "dialog-check" }, [neverEl, "Never show again"]);
    neverEl.addEventListener("change", function () {
      if (neverEl.checked) TD.store.set("sidePanelNo", true); else TD.store.del("sidePanelNo");
    });
    var box = TD.h("div", { "class": "dialog glass" }, [icon, title, body, never, btns]);
    var ov = TD.h("div", { "class": "dialog-ov" }, [box]);
    var timer = null, until = 0;
    function close() { clearInterval(timer); spCard = null; ov.classList.add("out"); setTimeout(function () { ov.remove(); }, 180); }
    function buttons(list) {
      TD.clear(btns);
      list.forEach(function (b) { if (b) btns.appendChild(TD.h("button", { "class": "btn" + (b.cls ? " " + b.cls : ""), text: b.label, onclick: b.fn })); });
      var first = btns.querySelector(".btn.gold") || btns.querySelector(".btn"); if (first) first.focus();
    }
    // Opening a window is just this once \u2014 the card comes back next time unless "Never show again" is ticked.
    function window_() { close(); TD.phoneWindowDirect(IGURL + path, "ig-phone"); }
    // An extension only reaches pages opened after it was installed, so a page that was already open has to
    // come back once before it can talk to the panel. Remember what was asked for across that reload.
    function reloadInto() { TD.store.set("spOpen", path); location.reload(); }
    function ready() {
      clearInterval(timer); never.hidden = true;
      title.innerHTML = "Instagram is <em>ready</em>";
      if (bridged()) {
        body.innerHTML = "Installed. Instagram opens in the panel beside TDPlay OS from here on \u2014 the dock icon, Reels, Explore and DMs all land there.";
        buttons([{ label: "Open Instagram", cls: "gold", fn: function () { close(); TD.openSidePanel(path); } }]);
      } else {
        body.innerHTML = "Installed. TDPlay OS comes back once so the panel can hear it, then Instagram opens.";
        buttons([{ label: "Open Instagram", cls: "gold", fn: reloadInto }]);
      }
    }
    function waiting() {
      never.hidden = true;
      title.innerHTML = "Installing <em>Instagram</em>";
      body.innerHTML = '<div class="sp-wait"><span class="sp-ring"></span>Waiting for your browser\u2026</div>' +
        "Press <b>Add to Chrome</b> in the tab that opened, then <b>Add extension</b> when it asks. This card notices on its own.";
      buttons([
        { label: "I've installed it", cls: "gold", fn: reloadInto },
        { label: "Open in a window instead", fn: window_ }
      ]);
      until = Date.now() + 300000;
      clearInterval(timer);
      timer = setInterval(function () {
        if (Date.now() > until) { clearInterval(timer); return; }
        TD.sidePanelDetect(function (found) { if (found && spCard) ready(); });
      }, 1500);
    }
    function start() {
      never.hidden = false;
      var store = spStore();
      title.innerHTML = "Install Instagram <em>to continue</em>";
      body.innerHTML = "Instagram doesn't let other websites show it. The TDPlay OS panel puts the real thing in your browser's side panel, beside the OS \u2014 once, about twenty seconds." +
        (store
          ? '<ol class="sp-steps"><li>Press <b>Install Now</b> \u2014 the Chrome Web Store opens in a new tab.</li>' +
            "<li><b>Add to Chrome</b>, then <b>Add extension</b> when Chrome asks \u2014 it always asks.</li>" +
            "<li>Come back here: Instagram opens by itself.</li></ol>"
          : '<ol class="sp-steps"><li>Press <b>Install Now</b> \u2014 the panel\u2019s folder opens on GitHub. <b>Code \u2192 Download ZIP</b>, then unzip it.</li>' +
            "<li>Open <b>chrome://extensions</b>, turn on <b>Developer mode</b>, press <b>Load unpacked</b> and choose the <b>chrome-sidepanel</b> folder.</li>" +
            "<li>Come back here: Instagram opens by itself.</li></ol>") +
        "It touches nothing but Instagram and TDPlay OS, and collects nothing.";
      buttons([
        { label: "Install Now", cls: "gold", fn: function () { window.open(store || HELP, "_blank", "noopener"); waiting(); } },
        { label: "Open in a window", fn: window_ }
      ]);
    }
    ov.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    (document.getElementById("desktop") || document.body).appendChild(ov);
    spCard = ov; ov.close = close;
    if (installed) ready(); else start();
    if (!installed) TD.sidePanelDetect(function (found) { if (found && spCard) ready(); });   // already there? skip ahead
    return ov;
  };

  // Coming back from an install: the page has the panel's bridge now, so finish what was asked for.
  function afterInstall() {
    var p = TD.store.get("spOpen", null);
    if (p == null) return;
    TD.store.del("spOpen");
    setTimeout(function () { TD.sidePanelSetup(p, bridged()); }, 500);   // one press opens it: the browser wants a click
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", afterInstall);
  else setTimeout(afterInstall, 0);

  var noPanelOnce = false;
  TD.phoneWindowDirect = function (url, name) { noPanelOnce = true; return TD.phoneWindow(url, name); };
  // About half the artist websites send a header that forbids being drawn inside another page. Only the
  // extension can lift it, and only once it has been allowed to; bridge.js keeps this attribute in step.
  TD.unframe = function () {
    try { return document.documentElement.getAttribute("data-tdplay-unframe") === "1"; } catch (e) { return false; }
  };
  TD.canUnframe = function () { return bridged() && !TD.unframe(); };     // there, but not switched on yet
  TD.insidePanel = function () { return !!panelParent(); };               // the OS itself, shown in the panel

  /* tdplay.site is the OS's own home — the month pages, the artist pages, the rest of the website. The OS
     is drawn inside one of those pages, so putting another one inside the OS would be the site within
     itself, and the side panel is no better a place for it. Every address of its own leaves for a tab of
     the browser the OS is running in, which is where that link was always meant to land. */
  TD.ownSite = function (url) {
    var d = TD.domain(url);
    return !!d && (d === "tdplay.site" || /\.tdplay\.site$/.test(d));
  };
  // A real tab of the browser itself. In the side panel a pop-up may be refused, and only the extension
  // can make a tab from there, so ask it — but try the ordinary way first, so an older panel still works.
  TD.openTab = function (url) {
    if (!url) return false;
    var w = null;
    try { w = window.open(url, "_blank"); } catch (e) { }
    if (w) return true;
    var inPanel = panelParent();
    if (inPanel) { try { parent.postMessage({ tdplayTab: url }, inPanel); return true; } catch (e) { } }
    return false;
  };
  // Wherever one of the OS's own pages is asked for. A browser that refuses the tab (a pop-up blocker, a
  // click it didn't see) still doesn't make the OS the place for it — the offer waits in the corner
  // instead, and pressing that is a click of your own, which no blocker argues with.
  TD.toOwnSite = function (url) {
    if (TD.openTab(url)) {
      TD.notify(TD.domain(url) + " opened in your browser", "tdplay.site is the OS's own website — it opens outside the OS.", { icon: TD.icons.ext, ms: 3000 });
    } else {
      TD.notify("Your browser blocked the tab", "Click here to open " + TD.domain(url) + " — the OS's own website opens outside the OS.",
        { icon: TD.icons.ext, ms: 9000, onclick: function () { TD.openTab(url); } });
    }
    return true;
  };
  // A website the OS's own browser can't draw goes to the side panel instead — it is a frame with no tab,
  // which is the one place the extension lifts the header that forbids framing.
  TD.openSitePanel = function (url) {
    if (!url || !TD.unframe()) return false;
    var parentPanel = panelParent();
    if (parentPanel) { try { parent.postMessage({ tdplaySite: url }, parentPanel); return true; } catch (e) { return false; } }
    if (!bridged()) return false;
    var root = document.documentElement;
    root.setAttribute("data-tdplay-site", url);                           // plain DOM: no reading across worlds
    try { root.dispatchEvent(new CustomEvent("tdplay-site", { bubbles: true })); } catch (e) { return false; }
    return true;
  };
  /* A site that refuses to be framed used to leave a toast in the corner, which is a poor way to offer
     something worth taking. It is the same kind of question as "go full screen?", so it is asked the
     same way — the OS's own card, with the same "don't ask again" as that one. Once per session unless
     you take it, and never again if you say so. */
  var askedUnframe = false;
  TD.offerUnframe = function (url) {
    if (askedUnframe || TD.store.get("unframeNo", false) || !TD.canUnframe()) return false;
    askedUnframe = true;
    TD.dialog({
      icon: '<img src="assets/logo.png" alt="" style="border-radius:18px">',
      title: "Show <em>" + TD.esc(TD.domain(url)) + "</em> in here?",
      body: "That site refuses to be drawn inside other apps, so it opened in a tab of its own. The side "
        + "panel extension can lift that \u2014 one switch, and artist websites open inside TDPlay OS instead.",
      check: { label: "Don't ask again", fn: function () { TD.store.set("unframeNo", true); } },
      buttons: [
        { label: "Set it up", cls: "gold", fn: function () { TD.askUnframe(); } },
        { label: "Not now" }
      ]
    });
    return true;
  };
  TD.askUnframe = function () {                                           // opens the extension's own page
    if (!bridged()) return false;
    try { document.documentElement.dispatchEvent(new CustomEvent("tdplay-options", { bubbles: true })); } catch (e) { return false; }
    return true;
  };

  /* Spotify and Apple Music links open in the apps, when they are installed. A link to the web player
     is the only kind anyone ever writes, so turn it into the address the app answers to: Spotify's
     spotify:album:<id>, Apple's music://. Asking is the only way to find out whether an app is there —
     if it is, it takes over and this page is hidden a moment later; if nothing happens, the web player
     opens instead, which is exactly where the link was pointing anyway. */
  var MUSIC = [
    [/^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|artist|playlist|show|episode|user)\/([A-Za-z0-9]+)/i,
      function (m) { return "spotify:" + m[1].toLowerCase() + ":" + m[2]; }],
    [/^https?:\/\/music\.apple\.com\/(.+)$/i,
      function (m) { return "music://music.apple.com/" + m[1]; }]
  ];
  TD.musicApp = function (url) {                       // the app's address, or null if it isn't one of theirs
    for (var i = 0; i < MUSIC.length; i++) {
      var m = MUSIC[i][0].exec(url || "");
      if (m) return MUSIC[i][1](m);
    }
    return null;
  };
  TD.openMusic = function (url) {
    var app = TD.musicApp(url);
    if (!app) return false;
    var gone = false;
    function away() { if (document.hidden) gone = true; }
    document.addEventListener("visibilitychange", away);
    try { window.location.href = app; } catch (e) { }   // installed: the app comes forward, we stay put
    setTimeout(function () {
      document.removeEventListener("visibilitychange", away);
      if (!gone && !document.hidden) window.open(url, "_blank", "noopener");   // not installed: the web player
    }, 1500);
    return true;
  };
  // every Spotify and Apple Music link in the OS, wherever it was written
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || !TD.musicApp(a.href)) return;
    e.preventDefault();
    TD.openMusic(a.href);
  }, true);

  // the path inside instagram.com ("sabrinaclaudio/", "p/<id>/"), or null for any other address
  TD.igPath = function (url) {
    var m = /^https?:\/\/(?:www\.)?instagram\.com(?:\/(.*))?$/i.exec((url || "").trim());
    return m ? (m[1] || "") : null;
  };
  // An Instagram address anywhere in the OS — an artist whose website is their Instagram, a link typed into
  // Artist Websites — belongs in the side panel when it's installed. True means the panel took it; false
  // leaves the caller to do exactly what it did before, which for these is a new tab.
  TD.openInPanel = function (url) {
    var path = TD.igPath(url);
    if (path == null || !TD.sidePanel) return false;
    return !!TD.openSidePanel(path);
  };
  // A click on an artist's own web link: inside TDPlay OS, in the Artist Websites window — except an
  // Instagram address, which TD.open hands to the side panel. ⌘/ctrl/middle-click still gets a real tab,
  // and so does a site that refuses to be framed, which Artist Websites sends out by itself.
  TD.openSite = function (e, url, title) {
    if (!url || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (TD.ownSite(url)) { TD.toOwnSite(url); return; }  // the OS's own website: out to the browser
    TD.open("browser", { url: url, title: title || TD.domain(url) });
  };

  // false → open the usual pop-up window; otherwise the panel took it (or the setup card did)
  function toSidePanel(url) {
    var m = /^https:\/\/(?:www\.)?instagram\.com\/(.*)$/.exec(url || "");
    if (!m) return false;
    if (noPanelOnce) { noPanelOnce = false; return false; }
    if (TD.sidePanel) return TD.openSidePanel(m[1]) && "panel";
    if (TD.sidePanelInstallable()) { TD.sidePanelSetup(m[1]); return "setup"; }
    return false;
  }

  TD.phoneWindow = function (url, name) {
    var took = toSidePanel(url);
    if (took) return took === "setup" ? { setup: true } : { sidePanel: true };
    function open() {
      var w = 420, h = Math.min(820, (screen.availHeight || 900) - 60);
      var left = Math.round((window.screenX || 0) + ((window.outerWidth || screen.width) - w) / 2);
      var top = Math.round((window.screenY || 0) + Math.max(0, ((window.outerHeight || screen.height) - h) / 2));
      var win = window.open(url, name || "tdos-phone", "popup=yes,width=" + w + ",height=" + h + ",left=" + left + ",top=" + top + ",resizable=yes,scrollbars=yes");
      if (!win) { TD.notify("Pop-up blocked", "Allow pop-ups for TDPlay OS to open this in a phone window.", { ms: 4000 }); phoneTookFs = false; return win; }
      phoneWin = win; watchPhone();
      [0, 120, 350, 700, 1200, 2000, 3000].forEach(function (d) { setTimeout(raisePhone, d); });   // survive the space switch
      // a window opened from a full-screen page can come up filling the screen — put it back to phone size
      setTimeout(function () {
        try {
          if (win.closed) return;
          if (win.outerWidth > w + 80 || win.outerHeight > h + 120) { win.resizeTo(w, h); win.moveTo(left, top); }
        } catch (e) { }
      }, 400);
      return win;
    }
    // Leave the page's full screen first: a pop-up opened from a full-screen page inherits it and takes
    // over the whole display instead of being a phone-sized window beside the OS.
    var fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) {
      phoneTookFs = true;                                   // remember to put the OS back when it closes
      // Opening during the full-screen exit puts the window behind the OS (macOS is still animating out of
      // the full-screen space), so wait for the transition to finish — the click still counts for pop-ups.
      var settle = function () { setTimeout(open, 1200); }, p;
      try { p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { }
      if (p && p.then) p.then(settle, settle); else settle();
      return { deferred: true };
    }
    return open();
  };

  // ---------------------------------------------------------------- store / bus
  TD.store = {
    get: function (k, d) { try { var v = localStorage.getItem("tdos:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("tdos:" + k, JSON.stringify(v)); } catch (e) { } },
    del: function (k) { try { localStorage.removeItem("tdos:" + k); } catch (e) { } }
  };
  var listeners = {};
  TD.bus = {
    on: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return function () { TD.bus.off(ev, fn); }; },
    off: function (ev, fn) { listeners[ev] = (listeners[ev] || []).filter(function (f) { return f !== fn; }); },
    emit: function (ev, data) { (listeners[ev] || []).slice().forEach(function (f) { try { f(data); } catch (e) { console.error(ev, e); } }); }
  };

  // ---------------------------------------------------------------- icons
  // ---- app icons: real brand marks (YouTube / Spotify / Apple Music glyph geometry from Simple Icons, CC0)
  //      and macOS-style tiles for the system apps. 64x64, rounded like an iOS icon.
  var YT_PATH = "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z";
  var SP_PATH = "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.6.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z";
  var AM_PATH = "M18.7 2.5v13.1a3.4 3.4 0 1 1-2-3.1V6.7L9.3 8.3v9.3a3.4 3.4 0 1 1-2-3.1V5.4a1 1 0 0 1 .8-1l9.4-2.1a1 1 0 0 1 1.2 1z";
  var SVG64 = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">';
  var tile = function (id, stops, inner, angle) {
    var grad = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="' + (angle === "v" ? "0" : "1") + '" y2="1">' +
      stops.map(function (st, i) { return '<stop offset="' + (i / Math.max(1, stops.length - 1)) + '" stop-color="' + st + '"/>'; }).join("") + "</linearGradient></defs>";
    return SVG64 + grad + '<rect x="0" y="0" width="64" height="64" rx="14.5" fill="url(#' + id + ')"/>' + inner +
      '<rect x=".5" y=".5" width="63" height="63" rx="14" fill="none" stroke="rgba(0,0,0,.35)"/></svg>';
  };
  var poly = function (n, r, cx, cy, fn) { var o = []; for (var i = 0; i < n; i++) o.push(fn(i * Math.PI * 2 / n, r, cx, cy)); return o.join(""); };
  // Safari compass: 72 ticks round the dial, needle red north-east / white south-west
  var safariTicks = poly(72, 23, 32, 32, function (a, r, cx, cy) {
    var long = (Math.round(a / (Math.PI * 2) * 72) % 6) === 0, r0 = long ? r - 4 : r - 2;
    return '<line x1="' + (cx + Math.cos(a) * r0).toFixed(1) + '" y1="' + (cy + Math.sin(a) * r0).toFixed(1) + '" x2="' + (cx + Math.cos(a) * r).toFixed(1) + '" y2="' + (cy + Math.sin(a) * r).toFixed(1) + '" stroke="#fff" stroke-width="' + (long ? 1.2 : .7) + '" stroke-opacity=".9"/>';
  });
  var gear = (function () { var pts = []; for (var i = 0; i < 16; i++) { var a = i * Math.PI / 8, r = i % 2 ? 22 : 17; for (var k = -1; k <= 1; k += 2) { var aa = a + k * (i % 2 ? .13 : .2); pts.push((32 + Math.cos(aa) * r).toFixed(1) + "," + (32 + Math.sin(aa) * r).toFixed(1)); } } return pts; })();
  TD.icons = {
    home: SVG64 + '<rect x="0" y="0" width="64" height="64" rx="14.5" fill="#0b0b12"/><image href="assets/logo.png" x="4" y="4" width="56" height="56" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 12px)"/><rect x=".5" y=".5" width="63" height="63" rx="14" fill="none" stroke="rgba(255,255,255,.18)"/></svg>',
    // Library: dark tile with a 2x2 grid of album tiles in the TDPlay colours
    library: tile("gLi", ["#32323b", "#101015"],
      '<defs><linearGradient id="gLi1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a5a"/><stop offset="1" stop-color="#c2181f"/></linearGradient>' +
      '<linearGradient id="gLi2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7cf3"/><stop offset="1" stop-color="#b52ca4"/></linearGradient>' +
      '<linearGradient id="gLi3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bafcfc"/><stop offset="1" stop-color="#2fb5c4"/></linearGradient>' +
      '<linearGradient id="gLi4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#d9a01e"/></linearGradient></defs>' +
      '<rect x="13" y="13" width="17" height="17" rx="4" fill="url(#gLi1)"/><rect x="34" y="13" width="17" height="17" rx="4" fill="url(#gLi2)"/>' +
      '<rect x="13" y="34" width="17" height="17" rx="4" fill="url(#gLi3)"/><rect x="34" y="34" width="17" height="17" rx="4" fill="url(#gLi4)"/>' +
      '<path d="' + AM_PATH + '" fill="rgba(255,255,255,.92)" transform="translate(16.5 16.5) scale(.42)"/>' +
      '<rect x="13" y="13" width="38" height="38" rx="4" fill="none" stroke="rgba(255,255,255,.08)"/>', "v"),
    // YouTube
    player: tile("gYt", ["#32323b", "#101015"], '<path d="' + YT_PATH + '" fill="#FF0000" transform="translate(11 11) scale(1.75)"/><path d="M9.545 15.568V8.432L15.818 12z" fill="#fff" transform="translate(11 11) scale(1.75)"/>', "v"),
    // Spotify
    spotify: tile("gSp", ["#191414", "#000000"], '<path d="' + SP_PATH + '" fill="#1ED760" transform="translate(11.5 11.5) scale(1.708)"/>', "v"),
    // Apple Music
    apple: tile("gAm", ["#FB5C74", "#FA233B"], '<path d="' + AM_PATH + '" fill="#fff" transform="translate(11 11) scale(1.75)"/>', "v"),
    // Artists: dark music-profile tile — silhouette with a note badge
    artists: tile("gAr", ["#32323b", "#101015"],
      '<circle cx="32" cy="31" r="21" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.12)"/>' +
      '<circle cx="32" cy="24" r="8.5" fill="#f4f4f7"/><path d="M15 50c1.2-10.5 8-16 17-16s15.8 5.5 17 16z" fill="#f4f4f7"/>' +
      '<circle cx="46.5" cy="45.5" r="9.5" fill="#ff2b2b" stroke="#101015" stroke-width="2.5"/>' +
      '<path d="' + AM_PATH + '" fill="#fff" transform="translate(40.2 39.2) scale(.52)"/>', "v"),
    // Safari
    browser: tile("gSa", ["#32323b", "#101015"],
      '<defs><radialGradient id="gSaB" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#37b3ff"/><stop offset="1" stop-color="#0a5ce6"/></radialGradient></defs><circle cx="32" cy="32" r="25" fill="url(#gSaB)"/>' + safariTicks +
      '<path d="M32 32L47.5 16.5 36 36z" fill="#ff3b30"/><path d="M32 32L16.5 47.5 28 28z" fill="#fff"/><path d="M47.5 16.5 36 36 28 28z" fill="#e0261d"/><path d="M16.5 47.5 28 28l8 8z" fill="#dcdce2"/>', "v"),
    // Terminal
    terminal: SVG64 + '<rect x="0" y="0" width="64" height="64" rx="14.5" fill="#1b1b1f"/><path d="M14.5 0h35A14.5 14.5 0 0 1 64 14.5V15H0v-.5A14.5 14.5 0 0 1 14.5 0z" fill="#d8d8dc"/><path d="M16 26l11 9-11 9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 44h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/><rect x=".5" y=".5" width="63" height="63" rx="14" fill="none" stroke="rgba(0,0,0,.4)"/></svg>',
    // Numbers
    stats: tile("gNu", ["#3fd964", "#1fa64a"], '<rect x="14" y="36" width="9" height="14" rx="1.5" fill="#fff"/><rect x="27.5" y="24" width="9" height="26" rx="1.5" fill="#fff"/><rect x="41" y="14" width="9" height="36" rx="1.5" fill="#fff"/>', "v"),
    // System Settings
    settings: tile("gSe", ["#b4b4ba", "#77777e"], '<polygon points="' + gear.join(" ") + '" fill="#3d3d42"/><circle cx="32" cy="32" r="7.5" fill="#c9c9ce"/>', "v"),
    // Instagram
    instagram: SVG64 + '<defs><radialGradient id="gIg" cx=".3" cy="1.05" r="1.25"><stop offset="0" stop-color="#fdd835"/><stop offset=".25" stop-color="#f9a825"/><stop offset=".5" stop-color="#e91e63"/><stop offset=".78" stop-color="#9c27b0"/><stop offset="1" stop-color="#3f51b5"/></radialGradient></defs>' +
      '<rect x="0" y="0" width="64" height="64" rx="14.5" fill="url(#gIg)"/>' +
      '<rect x="14" y="14" width="36" height="36" rx="10.5" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="32" cy="32" r="8.6" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="41.8" cy="22.2" r="2.4" fill="#fff"/>' +
      '<rect x=".5" y=".5" width="63" height="63" rx="14" fill="none" stroke="rgba(0,0,0,.35)"/></svg>',
    // Radio (Apple-style, no single "real" app for this one)
    radio: tile("gRa", ["#c77dff", "#7a2fe0"], '<circle cx="32" cy="34" r="5.5" fill="#fff"/><path d="M21 23a15 15 0 0 0 0 22M43 23a15 15 0 0 1 0 22M14 16a25 25 0 0 0 0 36M50 16a25 25 0 0 1 0 36" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>', "v"),
    about: SVG64 + '<rect x="0" y="0" width="64" height="64" rx="14.5" fill="#0b0b12"/><image href="assets/logo.png" x="4" y="4" width="56" height="56" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 12px)"/></svg>',
    keepup: tile("gKu", ["#32323b", "#101015"], '<path d="' + YT_PATH + '" fill="#FF0000" transform="translate(11 11) scale(1.75)"/><path d="M9.545 15.568V8.432L15.818 12z" fill="#fff" transform="translate(11 11) scale(1.75)"/>', "v"),
    // brand glyphs for link buttons (24px)
    youtube: TD.svg('<path d="' + YT_PATH + '"/>'),
    spotifyG: TD.svg('<path d="' + SP_PATH + '"/>'),
    appleG: TD.svg('<path d="' + AM_PATH + '"/>'),
    site: TD.svg('<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 9h-3a15.5 15.5 0 0 0-1.3-5.5A8 8 0 0 1 18.9 11zM12 4c.9 1.2 1.7 3.7 1.9 7h-3.8c.2-3.3 1-5.8 1.9-7zM5.1 11a8 8 0 0 1 4.3-5.5A15.5 15.5 0 0 0 8.1 11h-3zm0 2h3a15.5 15.5 0 0 0 1.3 5.5A8 8 0 0 1 5.1 13zm6.9 7c-.9-1.2-1.7-3.7-1.9-7h3.8c-.2 3.3-1 5.8-1.9 7zm2.6-1.5a15.5 15.5 0 0 0 1.3-5.5h3a8 8 0 0 1-4.3 5.5z"/>'),
    play: TD.svg('<path d="M8 5v14l11-7z"/>'),
    pause: TD.svg('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'),
    next: TD.svg('<path d="M6 6l8 6-8 6zM16 6h2v12h-2z"/>'),
    prev: TD.svg('<path d="M18 6l-8 6 8 6zM6 6h2v12H6z"/>'),
    shuffleG: TD.svg('<path d="M17 4l4 3-4 3V8h-2.5L9 16H4v-2h4L13.5 6H17V4zM4 8h4l1.6 2.3-1.2 1.8L7 10H4V8zm11 6h2v-2l4 3-4 3v-2h-3l-2.2-3.2 1.2-1.8L15 14z"/>'),
    repeatG: TD.svg('<path d="M7 7h10V4l4 3.5L17 11V9H9v4H7V7zm10 10H7v3l-4-3.5L7 13v2h8v-4h2v6z"/>'),
    ext: TD.svg('<path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h5v2H7v10h10v-3h2v5H5V5z"/>'),
    search: TD.svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', { fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round" }),
    back: TD.svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: TD.svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    reload: TD.svg('<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    star: TD.svg('<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/>')
  };
  TD.linkIcons = function (it, cls) {
    var out = [];
    var L = function (href, c, ic, title, go) {
      out.push(TD.h("a", { href: href, target: "_blank", rel: "noopener", "class": c, title: title, html: ic,
        onclick: function (e) { e.stopPropagation(); if (go) go(e); } }));
    };
    if (it.yt) L("https://www.youtube.com/watch?v=" + it.yt, "l-youtube", TD.icons.youtube, "Watch on YouTube");
    else if (it.youtube) L(it.youtube, "l-youtube", TD.icons.youtube, "Watch on YouTube");
    if (it.apple) L(it.apple, "l-apple", TD.icons.appleG, "Apple Music");
    if (it.spotify) L(it.spotify, "l-spotify", TD.icons.spotifyG, "Spotify");
    if (it.site) L(it.site, "l-site", TD.icons.site, "Artist website", function (e) { TD.openSite(e, it.site, it.artist); });
    return TD.h("div", { "class": cls || "links" }, out);
  };
})(window.TD);
