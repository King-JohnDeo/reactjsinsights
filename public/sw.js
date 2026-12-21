self.addEventListener("install", (event) =>
  event.waitUntil(caches.open("pg360-v3").then((c) => c.add("/offline.html"))),
);
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate" && event.request.method === "GET")
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/offline.html")),
    );
});
