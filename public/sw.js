/**
 * Sangini Offline-First Service Worker (Stage 3.4.3 security-hardened).
 *
 * Security & correctness rules:
 *  - Versioned cache name; old `sangini-pwa-*` caches deleted on activate.
 *  - Never caches non-GET requests (POST/PUT/DELETE).
 *  - Never caches `/api/*` (auth/session checks, VIP auth, Organizer AI, Redis).
 *  - Never caches `/auth` or household HTML navigations (prevents offline auth bypass).
 *  - Offline navigation falls back strictly to `/offline` (never cached `/home`).
 *  - Handles `PURGE_HTML_CACHE` messages on logout / account switch.
 *  - Static JS/CSS chunks, icons, manifest & images stay fast and offline-ready.
 */

const CACHE_PREFIX = "sangini-pwa-";
const CACHE_VERSION = "v2";
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

const APP_SHELL_URLS = [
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

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "PURGE_HTML_CACHE") {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((req) => {
              const u = new URL(req.url);
              if (u.pathname === "/offline") return false;
              const isStatic =
                u.pathname.startsWith("/_next/static/") ||
                u.pathname.startsWith("/images/") ||
                u.pathname.endsWith(".svg") ||
                u.pathname.endsWith(".png") ||
                u.pathname.endsWith(".jpg") ||
                u.pathname.endsWith(".webp") ||
                u.pathname.endsWith(".woff2") ||
                u.pathname === "/manifest.json";
              return !isStatic;
            })
            .map((req) => cache.delete(req))
        );
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Never cache POST/PUT/DELETE or any non-GET request
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache VIP auth, /api/auth/me, session-sensitive, AI, or any /api/* routes
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(
        () =>
          new Response(
            JSON.stringify({
              offline: true,
              fallback: true,
              error: "You are offline. Server-dependent actions require internet.",
            }),
            {
              status: 503,
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
              },
            }
          )
      )
    );
    return;
  }

  // HTML navigations: NEVER cache household routes or /auth (prevents offline auth bypass).
  // Offline fallback goes strictly to /offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request, { cache: "no-store" });
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const offlineFallback = await cache.match("/offline");
          if (offlineFallback) return offlineFallback;
          return new Response(
            "Sangini needs an internet connection to verify your account and load.",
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
