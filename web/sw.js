// Permite abrir la app y registrar ofrendas o recibos sin señal: guarda una copia de la app (no de los datos).
const CACHE = 'tesoreria-v3';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'app.js', 'styles.css', 'config.js', 'manifest.webmanifest', 'vendor/supabase-2.119.1.js', 'vendor/xlsx-0.18.5.full.min.js', 'vendor/fflate-0.8.2.js']).catch(() => { }))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const propio = u.origin === location.origin, cdn = u.hostname.endsWith('fonts.googleapis.com') || u.hostname.endsWith('fonts.gstatic.com');
  if (!propio && !cdn) return;               // la API de Supabase nunca se guarda en caché
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: propio }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
