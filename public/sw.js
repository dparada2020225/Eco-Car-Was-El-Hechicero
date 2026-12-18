// Service worker mínimo: permite instalar la app y abre más rápido.
// La API (/api) NUNCA se guarda en caché: los datos siempre vienen del servidor.
const CACHE = "car-wash-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // Páginas: primero la red (para tener siempre la última versión); si no hay internet, la copia guardada
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put("/", copia));
          return r;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  // Archivos con hash (/assets/...) e íconos: caché primero
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/iconos/")) {
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((r) => {
            if (r.ok) {
              const copia = r.clone();
              caches.open(CACHE).then((c) => c.put(e.request, copia));
            }
            return r;
          }),
      ),
    );
  }
});
