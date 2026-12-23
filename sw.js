// Garde l'appli en mémoire sur le téléphone : elle s'ouvre tout de suite, même sans internet.
const V = 'sticky-0.941'; // à changer à chaque mise à jour, avec APP_V dans app.js : le téléphone recharge alors les fichiers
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
  if (e.data === 'essai') e.waitUntil(remind('essai'));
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

// ---------- Notification des tâches ----------
// La liste est préparée par l'appli dans la base « mes-cultures-notif ». C'est Chrome qui réveille ce fichier : rien ne vient d'internet, rien n'y part.
const kv = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open('mes-cultures-notif', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => rej(r.error);
  r.onsuccess = () => { const t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { r.result.close(); res(q.result); }; t.onerror = t.onabort = () => { r.result.close(); rej(t.error); }; };
});
const kget = k => kv('readonly', s => s.get(k)).catch(() => undefined), kset = (k, v) => kv('readwrite', s => s.put(v, k)).catch(() => {});
const two = n => String(n).padStart(2, '0'), dayOf = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
async function remind(src) {
  const now = new Date(), t = dayOf(now), h = now.getHours(), cfg = await kget('cfg') || {}, days = await kget('jours') || {}, seen = await kget('vu') || {};
  const j = days[t], deja = seen.jour === t;
  if (src === 'chrome' && cfg.on && h < 22) { const r = await kget('reveils') || { debut: t, jours: [] }; if (!r.jours.includes(t)) await kset('reveils', { ...r, jours: [...r.jours, t].slice(-20) }); } // pour mesurer la fiabilité
  // réveil par Chrome : une seule fois par jour, s'il y a quelque chose, jamais après 22 h
  if (src === 'chrome' && (!cfg.on || !j || deja || h >= 22)) return;
  let late = 0; for (let k = 1; k <= 7; k++) { const d = new Date(now); d.setDate(d.getDate() - k); late += (days[dayOf(d)] || {}).tasks || 0; }
  const lines = j ? j.lignes.slice(0, 8) : [];
  if (j && j.lignes.length > 8) lines.push(`et ${j.lignes.length - 8} de plus`);
  if (j && late) lines.push(`+ ${late} en retard`);
  await self.registration.showNotification(!j ? 'Rien à faire aujourd\'hui' : cfg.discret ? `${j.n} chose${j.n > 1 ? 's' : ''} à faire` : j.titre, {
    body: cfg.discret ? '' : lines.join('\n'), tag: 'taches', icon: 'icon-192.png', badge: 'icon-192.png',
    renotify: src === 'essai' || h >= 7, silent: src !== 'essai' && h < 7 }); // la nuit : affichée sans bruit, à lire le matin
  await kset('vu', { at: +now, src, jour: src === 'essai' || !j ? seen.jour : t });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'taches') e.waitUntil(remind('chrome')); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
