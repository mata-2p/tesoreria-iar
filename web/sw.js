// Permite abrir la app y registrar ofrendas o recibos sin señal: guarda una copia de la app (no de los datos).
// Al publicar una versión nueva, sube el número de CACHE: el teléfono descarga todo de nuevo y borra la copia anterior.
const CACHE = 'tesoreria-v6';
const ARCHIVOS = ['./', 'index.html', 'app.js', 'validar.js', 'guia.js', 'recorrido.js', 'iconos.js', 'listas.js', 'controles.js', 'comprobantes.js', 'cartola.js', 'styles.css', 'config.js', 'manifest.webmanifest', 'fuentes/inter-latin.woff2',
  'marca/logo-isotipo-blanco.png', 'marca/logo-horizontal-negro.png', 'marca/logo-horizontal-blanco.png', 'marca/icono-32.png', 'marca/icono-180.png', 'marca/icono-192.png',
  'vendor/supabase-2.119.1.js', 'vendor/xlsx-0.18.5.full.min.js', 'vendor/fflate-0.8.2.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS).catch(() => { }))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // la API de Supabase nunca pasa por aquí ni se guarda
  // Primero la red (siempre la versión publicada); sin señal, la copia guardada.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
