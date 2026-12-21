const version = 'id-ink-v3'
const shell = [
  '/',
  '/app.js',
  '/images.js',
  '/vault.js',
  '/style.css',
  '/app.webmanifest',
  '/icon-180.png',
  '/icon-192.png',
  '/icon-512.png',
  '/cards.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(shell.map((path) => new Request(path, { cache: 'reload' })))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('id-ink-') && key !== version) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    event.request.method !== 'GET' ||
    url.origin !== location.origin ||
    !shell.includes(url.pathname)
  )
    return
  event.respondWith(
    caches
      .open(version)
      .then(async (cache) => (await cache.match(url.pathname)) || fetch(event.request)),
  )
})
