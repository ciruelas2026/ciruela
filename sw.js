const N = 'ciruela-1', BASE = ['./', 'app.js', 'estilo.css', 'd3.min.js', 'manifest.webmanifest', 'icono-180.png', 'icono-192.png', 'icono-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(N).then((c) => c.addAll(BASE.map((u) => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== N).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const datos = u.pathname.endsWith('/datos.bin');
  e.respondWith((async () => {
    const c = await caches.open(N);
    if (datos) { const g = await c.match(e.request); if (g) return g; }
    try { const r = await fetch(e.request); if (r.ok) { await c.put(e.request, r.clone()); if (datos) for (const q of await c.keys()) if (new URL(q.url).pathname === u.pathname && q.url !== e.request.url) await c.delete(q); } return r; }
    catch (x) { const g = await c.match(e.request, {ignoreSearch: datos || e.request.mode === 'navigate'}) || (e.request.mode === 'navigate' && await c.match('./')); if (g) return g; throw x; }
  })());
});
