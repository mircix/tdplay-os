var SITES = { origins: ["http://*/*", "https://*/*"] };
var card = document.getElementById("card"), word = document.getElementById("word");
var btn = document.getElementById("btn"), note = document.getElementById("note");

function paint(on) {
  card.classList.toggle("on", !!on);
  word.textContent = on ? "On" : "Off";
  btn.textContent = on ? "Turn it off" : "Turn it on";
  btn.className = on ? "off" : "go";
  note.textContent = on
    ? "Artist websites now open inside TDPlay OS. Reload any TDPlay OS tab you already have open."
    : "Websites that refuse to be framed will keep opening in a tab of their own.";
}

function read() { chrome.permissions.contains(SITES).then(paint, function () { paint(false); }); }

btn.addEventListener("click", function () {
  chrome.permissions.contains(SITES).then(function (has) {
    // Both of these have to be called straight from this click: Chrome won't ask on a page's behalf.
    return has ? chrome.permissions.remove(SITES) : chrome.permissions.request(SITES);
  }).then(read, function (e) { note.textContent = "Chrome wouldn't take that: " + e.message; });
});

chrome.permissions.onAdded.addListener(read);
chrome.permissions.onRemoved.addListener(read);
read();
