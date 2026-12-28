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

  if (request.method !== 'GET') return

  const url = new URL(request.url)
  const page =
    request.mode === 'navigate' &&
    [self.registration.scope, `${self.registration.scope}index.html`].includes(
      url.origin + url.pathname,
    )

  if (page) {
    event.respondWith(
      new Response(self.labHtml, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    )
    return
  }

  if (!paths.includes(request.url)) return

  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(request.url))
      .then((response) => response ?? fetch(request)),
  )
})
