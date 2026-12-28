import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

export function servePlaywrightBuild(directory, port) {
  const server = createStaticServer(directory)
  server.listen(port, '127.0.0.1')

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close())
  }
}

export function createStaticServer(dist, { gzip = false } = {}) {
  const prefix = '/personal-tools/'
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.wasm': 'application/wasm',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  }
  return createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(
        new URL(request.url, 'http://localhost').pathname,
      )
      if (!pathname.startsWith(prefix)) {
        response.writeHead(404).end()
        return
      }
      const relative = pathname.slice(prefix.length)
      const file = resolve(
        dist,
        relative + (pathname.endsWith('/') ? 'index.html' : ''),
      )
      if (!file.startsWith(dist + sep)) {
        response.writeHead(404).end()
        return
      }
      const body = await readFile(file)
      const extension = extname(file)
      const compressed =
        gzip &&
        extension !== '.woff2' &&
        Object.hasOwn(types, extension) &&
        request.headers['accept-encoding']
          ?.split(',')
          .some((encoding) => encoding.trim() === 'gzip')
      response.writeHead(200, {
        'Content-Type': types[extension] ?? 'application/octet-stream',
        ...(gzip ? { Vary: 'Accept-Encoding' } : {}),
        ...(compressed ? { 'Content-Encoding': 'gzip' } : {}),
      })
      response.end(compressed ? gzipSync(body) : body)
    } catch {
      response.writeHead(404).end()
    }
  })
}
