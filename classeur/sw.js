// Service worker : l'interface marche hors ligne ; les images de cartes déjà vues restent disponibles.
// Les réponses de l'API ne passent pas par ici : l'application les garde elle-même dans IndexedDB.

const VERSION = "classeur-1.1.0";
const SHELL_CACHE = `${VERSION}-shell`;
const IMG_CACHE = "classeur-img";
const IMG_MAX = 1500;

const SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./css/app.css",
  "./js/theme.js", "./js/app.js", "./js/util.js", "./js/db.js", "./js/api.js", "./js/store.js",
  "./js/ui.js", "./js/editor.js", "./js/chart.js", "./js/io.js",
  "./js/views/home.js", "./js/views/cards.js", "./js/views/sealed.js", "./js/views/sets.js",
  "./js/views/binder.js", "./js/views/add.js", "./js/views/settings.js",
  "./fonts/mona-sans-latin-wdth.woff2",
  "./icons/icon.svg", "./icons/icon-192.png", "./icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("classeur-") && key !== SHELL_CACHE && key !== IMG_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      event.respondWith(networkFirst(req, "./index.html"));
    } else {
      event.respondWith(staleWhileRevalidate(req));
    }
    return;
  }
  if (url.hostname === "assets.tcgdex.net") {
    event.respondWith(cardImage(req));
  }
  // api.tcgdex.net et le reste : réseau direct.
});

async function networkFirst(req, fallback) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(fallback, res.clone());
    return res;
  } catch {
    return (await cache.match(fallback)) || (await cache.match("./")) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const network = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await network) || Response.error();
}

// Images : on ne garde en cache que des réponses CORS (les réponses opaques coûtent très cher en quota).
async function cardImage(req) {
  const cache = await caches.open(IMG_CACHE);
  const cached = await cache.match(req.url);
  if (cached) return cached;
  try {
    const res = await fetch(req.url, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      cache.put(req.url, res.clone()).then(() => trim(cache)).catch(() => {});
      return res;
    }
    return res;
  } catch {
    try { return await fetch(req); } catch { return Response.error(); }
  }
}

let trimming = false;
async function trim(cache) {
  if (trimming) return;
  trimming = true;
  try {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - IMG_MAX; i++) await cache.delete(keys[i]);
  } finally { trimming = false; }
}
