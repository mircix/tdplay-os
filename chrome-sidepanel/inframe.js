/* Runs inside the websites the side panel shows — and only there. A frame of ours has this extension
   among its ancestor origins; the same page in an ordinary tab, or framed by somebody else, does not,
   and this script leaves it completely alone.

   Two jobs:
   - a link meant for a new tab stays in the panel instead, as a tab of the panel's own (and an Instagram
     link lands on the Instagram tab, where you're already signed in);
   - consent banners are hidden. A site's "remember my choice" is a cookie it writes for itself, and in a
     frame belonging to another site Chrome won't hand that cookie back on the next page, so the banner
     returns however many times it is answered. Nothing out here can change that, so rather than leave an
     unanswerable dialog over every page, the banner is kept out of sight. Nothing is accepted on your
     behalf: no choice is sent, so the site stays on its own defaults. */
(function () {
  var me = "chrome-extension://" + chrome.runtime.id, panel = false, os = false;
  try {
    var a = location.ancestorOrigins || [];
    for (var i = 0; i < a.length; i++) {
      if (a[i] === me) panel = true;                                         // shown in the side panel
      if (/^https:\/\/(www\.)?tdplay\.site$/.test(a[i]) || a[i] === "https://mircix.github.io") os = true;
    }                                                                        // or in TDPlay OS's own browser
  } catch (e) { }
  if (!panel && !os) return;
  if (/(^|\.)instagram\.com$/.test(location.hostname)) return;              // recover.js has that one
  if (/(^|\.)mircix\.github\.io$/.test(location.hostname)) return;          // TDPlay OS speaks for itself
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;

  // The usual consent managers, by the container each one is known by. Deliberately a list of names, not
  // a guess at anything that looks like a banner, so nothing of the site itself can disappear.
  var CMP = ["#onetrust-consent-sdk", "#onetrust-banner-sdk", "#ot-sdk-btn-floating",
    "#CybotCookiebotDialog", "#CybotCookiebotDialogBodyUnderlay", "#CookiebotWidget",
    "#usercentrics-root", "#didomi-host", "#qc-cmp2-container", ".qc-cmp2-container",
    "#truste-consent-track", ".osano-cm-window", "#cookie-law-info-bar", "#cookiescript_injected",
    "#cmpbox", "#cmpbox2", ".fc-consent-root", "#gdpr-cookie-message", ".cc-window", "#klaro"];
  var css = document.createElement("style");
  css.textContent = CMP.join(",") + "{display:none !important}";
  (document.head || document.documentElement).appendChild(css);
  // some of them lock the page behind the banner; it is going nowhere, so give scrolling back
  setTimeout(function () {
    [document.documentElement, document.body].forEach(function (el) {
      if (el && getComputedStyle(el).overflow === "hidden") el.style.setProperty("overflow", "auto", "important");
    });
  }, 800);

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

  /* Spotify and Apple Music links on a page shown inside TDPlay OS — the icons on an artist's page, say
     — belong in those apps when they are installed. The web address is the only kind anyone writes, so
     turn it into the one the app answers to and ask; if no app answers, the page the link pointed at
     opens as it always would. */
  var MUSIC = [
    [/^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|artist|playlist|show|episode|user)\/([A-Za-z0-9]+)/i,
      function (m) { return "spotify:" + m[1].toLowerCase() + ":" + m[2]; }],
    [/^https?:\/\/music\.apple\.com\/(.+)$/i,
      function (m) { return "music://music.apple.com/" + m[1]; }]
  ];
  function musicApp(url) {
    for (var i = 0; i < MUSIC.length; i++) {
      var m = MUSIC[i][0].exec(url || "");
      if (m) return MUSIC[i][1](m);
    }
    return null;
  }
  function openMusic(url) {
    var app = musicApp(url), gone = false;
    if (!app) return false;
    function away() { if (document.hidden) gone = true; }
    document.addEventListener("visibilitychange", away);
    try { window.location.href = app; } catch (e) { }
    setTimeout(function () {
      document.removeEventListener("visibilitychange", away);
      if (gone || document.hidden) return;                       // the app took over
      try { chrome.runtime.sendMessage({ site: url }); } catch (e) { }   // no app: the page itself
    }, 1500);
    return true;
  }

  // A link that wants a window of its own would leave the panel for a Chrome tab. Keep it here instead.
  window.addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;    // the browser's own way out
    var el = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!el || el.hasAttribute("download")) return;
    var u; try { u = new URL(el.getAttribute("href"), location.href); } catch (err) { return; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return;               // mailto:, tel:, intents
    // Spotify and Apple Music first, whether or not the link wanted a window of its own
    if (musicApp(u.href)) { e.preventDefault(); openMusic(u.href); return; }
    // tdplay.site is TDPlay OS's own website. Neither the panel nor a window inside the OS is the place
    // for it — it is the site all of this is part of, so it goes to a tab of the browser itself.
    if (/(^|\.)tdplay\.site$/.test(u.hostname)) {
      e.preventDefault();
      try { chrome.runtime.sendMessage({ tab: u.href }); } catch (err) { }
      return;
    }
    var target = (el.getAttribute("target") || "").toLowerCase();
    if (!target || target === "_self") return;                                   // ordinary browsing: let it be
    var ig = /(^|\.)instagram\.com$/.test(u.hostname);
    // In the panel every such link stays here. In TDPlay OS's own browser window the OS decides where
    // things go, so only Instagram is taken — into the panel, where you are already signed in.
    if (!panel && !ig) return;
    e.preventDefault();
    try { chrome.runtime.sendMessage(ig ? { instagram: u.pathname.replace(/^\//, "") + u.search } : { site: u.href }); }
    catch (err) { }
  }, true);
})();
