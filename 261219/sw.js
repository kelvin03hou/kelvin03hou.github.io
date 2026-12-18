const CACHE_NAME = "south-taiwan-trip-v1";
const BASE_URL = self.registration.scope;
const APP_FILES = [
  "./",
  "./index.html",
  "./travel.html",
  "./budget.html",
  "./checklist.html",
  "./itinerary.html",
  "./site.css",
  "./site.js",
  "./alien-beef-soup-menu.png",
  "./gangyuan-beef-noodles-menu.png",
  "./hao-niu-beef-soup-menu.png",
  "./liuhe-zhuangji-menu.png",
  "./qianjin-braised-pork-rice-menu.png",
  "./qijin-seafood-menu.png",
  "./wu-sheng-beef-pork-stall.png",
  "./wu-sheng-grilled-mountain-pork.png",
  "./xiaozhang-breakfast-menu.png",
  "./xin-ma-la-menu.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES.map((file) => new URL(file, BASE_URL))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

async function fetchAndCache(request, cache) {
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return null;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (request.mode === "navigate") {
      const response = await fetchAndCache(request, cache);
      if (response) return response;

      const cachedPage = await cache.match(request, { ignoreSearch: true });
      return cachedPage || cache.match(new URL("./index.html", BASE_URL));
    }

    const cachedResponse = await cache.match(request);
    if (request.destination === "image" && cachedResponse) return cachedResponse;

    const networkResponse = fetchAndCache(request, cache);
    if (cachedResponse) {
      event.waitUntil(networkResponse);
      return cachedResponse;
    }
    return (await networkResponse) || new Response("", { status: 503 });
  })());
});
