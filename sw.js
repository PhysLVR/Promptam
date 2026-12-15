/* Service Worker — پرامپتـام v2 */
const CACHE_PREFIX = "promptam-";
const CACHE = CACHE_PREFIX + "cache-v30";
const APP_VERSION = "2.0";

const CORE = [
  "./",
  "./index.html",
  "./library.json",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
];

/* فونت‌های CDN — در دسترس نبودن بحرانی نیست */
const FONTS = [
  "https://cdn.jsdelivr.net/npm/@fontsource/vazirmatn@5.0.16/arabic-300.css",
  "https://cdn.jsdelivr.net/npm/@fontsource/vazirmatn@5.0.16/arabic-400.css",
  "https://cdn.jsdelivr.net/npm/@fontsource/vazirmatn@5.0.16/arabic-700.css",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.allSettled([
        c.addAll(CORE),
        c.addAll(FONTS),
        c.add("https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;500;700&display=swap"),
        c.add("https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;700&display=swap"),
      ])
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host)) return;

  /* navigation: network-first با fallback به کش */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  /* باقی: stale-while-revalidate */
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});

/* پیام‌ها: update فوری */
self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING" || e.data?.type === "SKIP_WAITING") self.skipWaiting();
});
