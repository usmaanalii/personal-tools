const prefix = 'tilawa-lab-shell-'
const cacheName = prefix + self.assets.join(',')
const paths = self.assets.map(
  (path) => new URL(path, self.registration.scope).href,
)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(paths)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(prefix) && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  const page =
    request.mode === 'navigate' &&
    [self.registration.scope, `${self.registration.scope}index.html`].includes(
      url.origin + url.pathname,
    )
  const key = page ? self.registration.scope : request.url

  if (request.method !== 'GET' || !paths.includes(key)) return

  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(key))
      .then((response) => response ?? fetch(request)),
  )
})
