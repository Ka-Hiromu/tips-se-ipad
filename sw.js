// Tips_SE iPad — Service Worker（アプリシェルをキャッシュしオフライン動作）
// 音源は IndexedDB 管理のためここではキャッシュしない。
const CACHE = "tips-se-ipad-v1";
const ASSETS = [
  "./", "./index.html", "./styles.css",
  "./js/app.js", "./js/engine.js", "./js/storage.js",
  "./manifest.webmanifest",
  "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  e.respondWith(
    caches.match(req).then((cached) =>
      cached || fetch(req).catch(() => caches.match("./index.html"))
    )
  );
});
