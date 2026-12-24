// Offline support: keep the app's files so it opens with no signal (a launch site). Network first, so a new
// version is picked up whenever there is a connection; the cached copy is used when offline or when the network
// takes more than 3 s (weak signal at a launch site). "no-cache" skips the browser's HTTP cache, so all the files
// come from the same deploy instead of a mix of old and new for the ten minutes GitHub Pages lets them be cached.
const CACHE = "tinyfc-v3";
const FILES = ["./", "index.html", "theme.js", "style.css", "app.js", "stlink.js", "decode.js", "attitude.js", "view3d.js", "vendor/three.js",
  "vendor/fonts.css", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const net = fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok || r.type === "opaque") { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  });
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  const slow = new Promise(res => setTimeout(res, 3000)).then(cached).then(r => r || net);
  e.respondWith(Promise.race([net.catch(() => cached()), slow]));
});
