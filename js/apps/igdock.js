/* Instagram docked down the right of the desktop — the desktop build's own side panel.

   On the web this job belongs to the Chrome extension, which has to lift framing headers and talk to a
   side panel it does not own. Here the OS is Chromium itself: the panel is a <webview>, Instagram has no
   say in whether it may be shown, and the session is the app's own, so a sign-in lasts. */
(function (TD) {
  "use strict";
  if (!TD.desktop) return;                                   // the web build has the extension for this

  var IG = "https://www.instagram.com/";
  var el, bar, viewBox, view;

  function build() {
    if (el) return;
    el = document.getElementById("igdock");
    bar = el.querySelector(".igdock-bar");
    viewBox = document.getElementById("igdock-view");
    view = document.createElement("webview");
    view.setAttribute("partition", "persist:tdig");          // its own session, kept between runs
    view.setAttribute("allowpopups", "");
    view.setAttribute("src", IG);
    viewBox.appendChild(view);

    bar.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button[data-ig]") : null;
      if (!b) return;
      var go = b.dataset.ig;
      if (go === "close") return TD.igDock.close();
      if (go === "reload") return view.reload();
      if (go === "back") return view.canGoBack && view.canGoBack() && view.goBack();
      if (go === "fwd") return view.canGoForward && view.canGoForward() && view.goForward();
      open_(go);
    });
  }

  function lit(path) {
    [].forEach.call(bar.querySelectorAll("button[data-ig]"), function (b) {
      var g = b.dataset.ig;
      if (g === "close" || g === "reload" || g === "back" || g === "fwd") return;
      b.classList.toggle("on", g === path);
    });
  }

  function open_(path) {
    build();
    var u; try { u = new URL(path || "", IG); } catch (e) { return; }
    if (u.origin !== new URL(IG).origin) return;             // Instagram and nowhere else
    el.hidden = false;
    document.body.classList.add("igdocked");
    try { view.src = u.href; } catch (e) { }
    lit(typeof path === "string" ? path : "");
    TD.bus.emit("igdock:open");
  }

  TD.igDock = {
    open: open_,
    close: function () {
      if (!el) return;
      el.hidden = true;
      document.body.classList.remove("igdocked");
      TD.bus.emit("igdock:close");
    },
    isOpen: function () { return !!el && !el.hidden; }
  };
})(window.TD);
