/* Tells the OS it is running as a desktop app, so its browser can use real Chromium views. */
const { contextBridge, ipcRenderer, shell } = require("electron");
const pkg = require("./package.json");

contextBridge.exposeInMainWorld("TD_DESKTOP", {
  version: pkg.version,
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  // a link the main process caught before it could open a window of its own
  onOpen: (fn) => ipcRenderer.on("tdplay:open", (_e, url) => fn(url)),
  // "Open in My Browser": the one thing that is meant to leave
  openExternal: (url) => { if (/^https?:/.test(url)) shell.openExternal(url); }
});
