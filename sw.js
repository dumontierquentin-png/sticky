// Garde l'appli en mémoire sur le téléphone : elle s'ouvre tout de suite, même sans internet.
const V = 'sticky-0.94'; // à changer à chaque mise à jour, avec APP_V dans app.js : le téléphone recharge alors les fichiers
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
// La liste est préparée par l'appli dans la base « mes-cultures-notif ». Le signal reçu est vide : rien ne vient d'internet.
const kv = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open('mes-cultures-notif', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => rej(r.error);
  r.onsuccess = () => { const t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { r.result.close(); res(q.result); }; t.onerror = t.onabort = () => { r.result.close(); rej(t.error); }; };
});
const kget = k => kv('readonly', s => s.get(k)).catch(() => undefined), kset = (k, v) => kv('readwrite', s => s.put(v, k)).catch(() => {});
const two = n => String(n).padStart(2, '0'), dayOf = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
async function remind(src) {
  const now = new Date(), t = dayOf(now), cfg = await kget('cfg') || {}, days = await kget('jours') || {}, seen = await kget('vu');
  if (src === 'push') await kset('signal', +now);
  const past = (cfg.hours || []).filter(h => h <= two(now.getHours()) + ':' + two(now.getMinutes())).pop(); // dernier rappel dû aujourd'hui
  const slot = t + ' ' + (past || '');
  if (src === 'chrome' && (!cfg.on || !past || (seen && seen.slot === slot))) return; // trop tôt, coupé, ou déjà fait
  const min = new Date(now); min.setDate(min.getDate() - 7); const from = dayOf(min);
  const todo = [], late = [], info = [];
  for (const d of Object.keys(days).sort()) if (d >= from && d <= t) for (const x of days[d]) { if (x.info) { if (d === t) info.push(x.txt); } else if (!x.ok) (d === t ? todo : late).push(x.txt); }
  const n = todo.length + late.length;
  if (src === 'chrome' && !n && !info.length) return;
  const lines = [...todo, ...info, ...late.map(x => 'En retard : ' + x)];
  const title = n ? `${n} chose${n > 1 ? 's' : ''} à faire` : info.length ? 'À savoir aujourd\'hui' : 'Rien à faire aujourd\'hui';
  const body = cfg.discret ? (late.length ? `dont ${late.length} en retard` : '') : lines.slice(0, 6).join('\n') + (lines.length > 6 ? `\net ${lines.length - 6} de plus` : '');
  await self.registration.showNotification(title, { body, tag: 'taches', renotify: !!n && !(src !== 'essai' && seen && seen.slot === slot), silent: !n && src !== 'essai', icon: 'icon-192.png', badge: 'icon-192.png', data: 1 });
  await kset('vu', { at: +now, src, slot: src === 'essai' ? '' : slot });
}
self.addEventListener('push', e => e.waitUntil(remind('push')));
self.addEventListener('periodicsync', e => { if (e.tag === 'taches') e.waitUntil(remind('chrome')); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
