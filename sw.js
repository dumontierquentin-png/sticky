// Garde l'appli en mémoire sur le téléphone : elle s'ouvre tout de suite, même sans internet.
const V = 'sticky-0.931'; // à changer à chaque mise à jour, avec APP_V dans app.js : le téléphone recharge alors les fichiers
const SHARE = 'sticky-partage'; // photos reçues de la Galerie, en attente
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];

// Tous les fichiers de la nouvelle version, frais, ou rien du tout (addAll échoue si un seul manque).
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== SHARE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// La nouvelle version attend : elle prend la place quand l'appli le demande, ou quand l'appli a été complètement fermée.
self.addEventListener('message', e => {
  if (e.data === 'version' && e.ports[0]) e.ports[0].postMessage(V);
  if (e.data === 'activer') self.skipWaiting();
});

// « Partager » depuis la Galerie : on range les photos, puis on ouvre l'écran de choix.
async function receive(req) {
  try {
    const files = (await req.formData()).getAll('photos').filter(f => f && f.size), c = await caches.open(SHARE);
    for (let i = 0; i < files.length; i++) await c.put(`recu-${Date.now()}-${i}`, new Response(files[i], { headers: { 'content-type': files[i].type || 'image/jpeg', 'x-date': String(files[i].lastModified || Date.now()) } }));
  } catch (e) {}
  return Response.redirect('./#partage', 303);
}

// Copie en mémoire d'abord ; internet seulement pour ce qui n'y est pas.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/partage')) return e.respondWith(receive(e.request));
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(V).then(c => c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
