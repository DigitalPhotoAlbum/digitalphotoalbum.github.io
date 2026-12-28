/* Lets the app open without internet. It asks the network first, so updates arrive by themselves. */
const C = 'talk-13', SHELL = ['./', 'index.html', 'phones.html', 'config.js', 'drive.js', 'lock.js', 'help.html', 'privacy.html', 'manifest.webmanifest', 'theme.css', 'theme.js', 'logo-192.png', 'logo-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), mine = u.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || (!mine && !font)) return;
  const keep = r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  if (font) { e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(keep))); return; }
  const net = fetch(e.request).then(keep), slow = new Promise(r => setTimeout(r, 3000));
  net.catch(() => {});
  e.respondWith(Promise.race([net, slow]).catch(() => null).then(async r => r || await caches.match(e.request, { ignoreSearch: true }) || net));
});
