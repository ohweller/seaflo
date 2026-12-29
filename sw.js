// keeps the whole app on the device; the name changes whenever any file does
const CACHE = 'lowbehold-a1f391dabf4a', FILES = ["./", "coach.html", "icon-180.png", "icon-192.png", "icon-512.png", "manifest.webmanifest"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(skyjo|lowbehold)-/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = u.origin + u.pathname.replace(/\/index\.html$/, '/'); // one copy of each page, whatever comes after the ?
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key);
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok && !r.redirected && r.type === 'basic') return c.put(key, r.clone()).then(() => r); return r; });
    if (hit && e.request.mode === 'navigate') return Promise.race([net, new Promise((_, no) => setTimeout(no, 2500))]).catch(() => hit); // newest page when online, saved page when not
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => e.request.mode === 'navigate' ? c.match('./') : Response.error());
  }));
});
