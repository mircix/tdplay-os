/* TDPlay OS, as a desktop app.

   The point of this build is the browser: in a web page, Artist Websites can only use an iframe, and
   half the web refuses to be framed. Here the OS is a Chromium window of its own, so its browser can use
   <webview> — real Chromium views with their own sessions, their own history, and no framing rules to
   argue with. Everything else is the same TDPlay OS, loaded from the files beside this one.

   The OS is served over a scheme of its own, tdplay://os, rather than file://. A standard, secure scheme
   keeps fetch(), localStorage and the rest working exactly as they do on the web, and keeps one stable
   origin, so settings and sign-ins survive a restart. */
const { app, BrowserWindow, protocol, net, shell, session } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const isInstagram = (url) => {
  try { return /(^|\.)instagram\.com$/.test(new URL(url).hostname); } catch (e) { return false; }
};

const OS_DIR = app.isPackaged ? path.join(process.resourcesPath, "os") : path.join(__dirname, "..");
const HOME = "tdplay://os/index.html";

protocol.registerSchemesAsPrivileged([{
  scheme: "tdplay",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

function serveOS() {
  protocol.handle("tdplay", (req) => {
    const url = new URL(req.url);
    // tdplay://os/<path> — anything outside the OS folder is refused, whatever the path says
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    const file = path.resolve(OS_DIR, rel);
    if (file !== OS_DIR && !file.startsWith(OS_DIR + path.sep)) return new Response("no", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function makeWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#07070c",
    titleBarStyle: "hiddenInset",            // the OS draws its own bar; keep the traffic lights
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,                      // this is the whole reason the desktop build exists
      backgroundThrottling: false            // music keeps playing when the window is behind
    }
  });

  /* Where a link goes. Nothing opens a window of its own and nothing leaves for the system browser:
     the OS has a real browser now, so every address lands there — except Instagram, which belongs in
     the panel down the right, signed in and ready. The OS itself decides which is which; the main
     process only has to make sure no link escapes first. */
  const toOS = (url) => { if (/^https?:/.test(url)) win.webContents.send("tdplay:open", url); };

  win.webContents.setWindowOpenHandler(({ url }) => { toOS(url); return { action: "deny" }; });

  win.webContents.on("did-attach-webview", (_e, contents) => {
    contents.setWindowOpenHandler(({ url }) => { toOS(url); return { action: "deny" }; });
    // a tap on an Instagram link inside a website: that one is the panel's, not this view's
    contents.on("will-navigate", (e, url) => {
      if (!isInstagram(url)) return;
      e.preventDefault();
      toOS(url);
    });
  });

  win.loadURL(HOME);
  return win;
}

app.whenReady().then(() => {
  serveOS();
  // the browser's views share one persistent session, so a sign-in survives a restart
  session.fromPartition("persist:tdweb");
  makeWindow();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) makeWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
