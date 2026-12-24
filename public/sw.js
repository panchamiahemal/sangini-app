/**
 * Sangini Offline-First Service Worker (versioned cache).
 *
 * Security & correctness rules:
 *  - Versioned cache name; old `sangini-pwa-*` caches deleted on activate.
 *  - Never caches non-GET requests (POST/PUT/DELETE).
 *  - Never caches `/api/*` (VIP auth, session checks, Organizer AI, Redis).
 *  - Never caches failed, non-200, or opaque responses.
 *  - Same-origin app shell routes, static JS/CSS chunks, icons & images load offline
 *    after the user visits Sangini online at least once.
 */

const CACHE_PREFIX = "sangini-pwa-";
const CACHE_VERSION = "v1";
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

const APP_SHELL_URLS = [
  "/",
  "/home",
  "/rasoi",
  "/hisab",
  "/chat",
  "/earning",
  "/profile",
  "/offline",
  "/manifest.json",
  "/icon-192.svg",
  "/icon-512.svg",
  "/images/welcome-hero.png",
  "/images/bandhani-hunar.svg",
  "/images/kitchen-after.svg",
  "/images/kitchen-before.svg",
  "/images/moong-chilla.svg",
  "/images/sabudana-khichdi.svg",
];

function isCacheableResponse(response) {
  return (
    response &&
    response.ok &&
    response.status === 200 &&
    response.type === "basic"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_URLS.map(async (url) => {
          try {
            const res = await fetch(url, { cache: "no-store" });
            if (isCacheableResponse(res)) {
              await cache.put(url, res);
            }
          } catch {
            // Individual asset miss should not break SW installation
          }
        })
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Never cache POST/PUT/DELETE or any non-GET request
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache VIP auth, session-sensitive, AI, or any /api/* routes
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({
              offline: true,
              fallback: true,
              error: "You are offline. Server-dependent actions require internet.",
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          )
      )
    );
    return;
  }

  // HTML navigations: network-first, updating cache on 200 OK; offline fallback chain
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const networkRes = await fetch(request);
          if (isCacheableResponse(networkRes)) {
            cache.put(url.pathname, networkRes.clone()).catch(() => undefined);
          }
          return networkRes;
        } catch {
          const cachedRoute =
            (await cache.match(url.pathname)) ||
            (await cache.match("/home")) ||
            (await cache.match("/offline"));
          if (cachedRoute) return cachedRoute;
          return new Response(
            "Sangini needs an internet connection for its first load.",
            { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  // Static Next.js chunks, images, icons & manifest: cache-first with network backfill
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname === "/manifest.json";

  if (isStaticAsset) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((res) => {
            if (isCacheableResponse(res)) {
              cache.put(request, res.clone()).catch(() => undefined);
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(fetchPromise);
          return cached;
        }
        const net = await fetchPromise;
        return (
          net ||
          new Response("", { status: 504, statusText: "Offline Asset Unavailable" })
        );
      })()
    );
  }
});
