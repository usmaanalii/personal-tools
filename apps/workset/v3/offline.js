const assets = 'ASSET_LIST'
const prefix = 'workset-v3-synthetic:'
const nameOfCache = prefix + assets.join(',')
const files = ['./', ...assets].map(
  (path) => new URL(path, self.registration.scope).href,
)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(nameOfCache)
      .then((cache) =>
        cache.addAll(
          files.map((url) => new Request(url, { redirect: 'error' })),
        ),
      ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(prefix) && key !== nameOfCache)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event

  if (request.method !== 'GET' || !files.includes(request.url)) return

  event.respondWith(
    fetch(request).catch(async (error) => {
      const cached = await caches.match(request.url, { cacheName: nameOfCache })

      if (!cached) throw error

      return cached
    }),
  )
})
