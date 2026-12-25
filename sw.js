// Skipping Legends service worker: lets Chrome install the game and keeps a copy so it opens without signal.
// It always asks the site for the newest version first, skipping the browser's saved copy, and falls back to the saved copy offline.
var CACHE = "skipping-legends-v8";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(["./", "index.html", "art/title.jpg", "icon-192.png"]); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var same = new URL(e.request.url).origin === location.origin;
  var req = same ? new Request(e.request, { cache: "no-cache" }) : e.request;
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.ok && same) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () { return caches.match(e.request); }));
});
