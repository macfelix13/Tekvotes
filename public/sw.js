const CACHE_VERSION = "tekvotes-pwa-v3";
const OFFLINE_URL = "/offline";
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API, auth, or operational portal routes
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/org") ||
    url.pathname.startsWith("/judge")
  ) {
    return;
  }

  // Navigation requests: network-first, fallback to cache or /offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return cached || caches.match(OFFLINE_URL);
        })
    );
    return;
  }

  // Static assets: stale-while-revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "TekVotes", body: event.data.text() };
  }

  const title = payload.title || "TekVotes";
  const body = payload.body || "You have a new update on TekVotes.";
  const options = {
    body,
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    tag: payload.tag || "tekvotes-notification",
    renotify: true,
    data: {
      url: payload.url || "/",
      title,
      body,
      ...(payload.data || {}),
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const targetPath = notifData.url || "/";
  const parsedTarget = new URL(targetPath, self.location.origin);

  const notifTitle = String(notifData.title || event.notification.title || "TekVotes").slice(0, 120);
  const notifBody = String(notifData.body || event.notification.body || "").slice(0, 260);
  if (notifTitle) parsedTarget.searchParams.set("_nt", notifTitle);
  if (notifBody) parsedTarget.searchParams.set("_nb", notifBody);

  const targetUrl = parsedTarget.href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("navigate" in client && "focus" in client) {
          return client
            .navigate(targetUrl)
            .then((navigated) => {
              const active = navigated || client;
              try {
                active.postMessage({
                  type: "TEKVOTES_PUSH_OPENED",
                  title: notifTitle,
                  body: notifBody,
                });
              } catch {
                // Ignore postMessage failure
              }
              return active.focus();
            })
            .catch(() => {
              if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
              return undefined;
            });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
