const prefix = `${self.route}-shell-`
const cacheName = prefix + self.assets.join(',')
const paths = self.assets.map(
  (path) => new URL(path, self.registration.scope).href,
)
const suite = new URL('../', self.registration.scope)

async function loadPrintedPage(request) {
  const cache = await caches.open('tilawa-lab-qul-v1')
  const saved = await cache.match(request)

  if (saved && request.cache !== 'reload') return saved

  const response = await fetch(request).catch((error) => {
    if (saved) return saved

    throw error
  })

  if (response.ok && response !== saved)
    await cache.put(request, response.clone())

  return response
}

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
      .then(() => {
        // The trial can keep playing the open memo. Take control on the next navigation.
        if (self.route !== 'recitation-trial') return self.clients.claim()
      }),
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
      new Response(self.pageHtml, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    )
    return
  }

  if (
    request.url.startsWith(suite.href) &&
    /^qul(?:-1405h)?\/p\d+\.(json|woff2)$/.test(
      request.url.slice(suite.href.length),
    )
  ) {
    event.respondWith(loadPrintedPage(request))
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
