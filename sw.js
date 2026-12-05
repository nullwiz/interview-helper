// Keeps the big, never-changing files under vendor/ (Python, the formatter, the editor, fonts) in the browser for good,
// so a returning visit starts Python without downloading it again, even after a new deploy. Everything else goes to the network as usual, so an
// edit to a lesson or a problem shows on the next reload.
// Change VERSION whenever a file under vendor/ changes, so browsers drop the old copies. The lesson recordings are
// not kept here: re-recording a chapter rewrites the same file name.
const VERSION = 'v1';
const KEEP = /\/vendor\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== VERSION) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !KEEP.test(new URL(request.url).pathname) || request.headers.has('range')) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  })());
});
