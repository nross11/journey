// Journey service worker: offline app shell + reminder notifications.
const CACHE = 'journey-v14';
const SHELL = ['/', '/index.html', '/css/app.css', '/vendor/three.min.js', '/manifest.webmanifest', '/icons/icon-192.png',
  '/js/main.js', '/js/store.js', '/js/rules.js', '/js/dates.js', '/js/combat.js', '/js/ui.js', '/js/voxel.js', '/js/today.js',
  '/js/journal.js', '/js/badges.js', '/js/heroview.js', '/js/settingsview.js', '/js/onboarding.js', '/js/battle.js', '/js/battleview.js', '/js/push.js', '/js/update.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// App files: network first (so updates show up), cache as fallback when offline. API calls are never cached.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
});

// Pushes carry no payload. Ask the server what to say (the session cookie comes along).
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let msg = { title: 'Journey', body: 'Evening check-in: a quick log keeps your hero growing.' };
    try { const r = await fetch('/api/push/message', { credentials: 'include' }); if (r.ok) msg = { ...msg, ...(await r.json()) }; } catch { /* use the default */ }
    await self.registration.showNotification(msg.title, { body: msg.body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'journey-checkin' });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/');
  }));
});
