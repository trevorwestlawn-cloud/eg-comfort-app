// Lets the visit app open with no signal. Pages come from the network first, so a
// new release shows up as soon as there is a connection. /api is never cached.
const CACHE = "eg-visit-app";

async function saveApp() {
  const manifest = await (await fetch("/asset-manifest.json", { cache: "no-store" })).json();
  const files = ["/", "/logo.webp"].concat(manifest.entrypoints.map((f) => "/" + f));
  const cache = await caches.open(CACHE);
  await cache.addAll(files.map((f) => new Request(f, { cache: "reload" })));
  for (const req of await cache.keys()) if (!files.includes(new URL(req.url).pathname)) await cache.delete(req);
}

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(saveApp()); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function page(event) {
  const saved = await caches.match("/");
  try {
    const signal = saved ? AbortSignal.timeout(5000) : undefined;
    const fresh = await fetch(event.request, { signal });
    event.waitUntil(saveApp().catch(() => {}));
    return fresh;
  } catch (err) {
    if (saved) return saved;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") e.respondWith(page(e));
  else e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
