/* Minimal service worker: Chrome only offers the "Add to Home screen" install
   prompt when the site has a manifest and a worker with a fetch handler. It does
   not cache anything, every request still goes to the network. */
self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(function () {
      return caches.match(event.request).then(function (hit) {
        return hit || Response.error();
      });
    })
  );
});
