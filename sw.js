const CACHE = 'mi-contador-v4';
const LOCAL = ['./', 'index.html', 'styles.css', 'acciones.css', 'app.js', 'acciones.js', 'nube.js', 'manifest.json', 'icon.svg'];
const CDN = ['https://cdn.tailwindcss.com', 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js', 'https://unpkg.com/lucide@0.263.1/dist/umd/lucide.min.js'];
const RUNTIME = ['https://www.gstatic.com/firebasejs/13.4.0/'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(LOCAL);
    await Promise.all(CDN.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)).catch(() => { })));
  }));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN.some(u => req.url.startsWith(u.split('?')[0])) || RUNTIME.some(u => req.url.startsWith(u));
  if (!sameOrigin && !isCdn) return;
  if (sameOrigin) {
    e.respondWith(caches.open(CACHE).then(async c => {
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r && r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return c.match('index.html');
        return new Response('', { status: 504 });
      }
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { net.catch(() => { }); return hit; }
    const r = await net; if (r) return r;
    return new Response('', { status: 504 });
  }));
});
