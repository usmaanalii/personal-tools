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

function sendAudio(response, body, range) {
  const headers = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' }
  const match = /^bytes=(\d+)-(\d*)$/.exec(range ?? '')

  if (!match)
    return response
      .writeHead(200, { ...headers, 'Content-Length': body.length })
      .end(body)

  const start = Number(match[1])
  const end = Math.min(Number(match[2] || body.length - 1), body.length - 1)

  if (start > end)
    return response
      .writeHead(416, { 'Content-Range': `bytes */${body.length}` })
      .end()

  response.writeHead(206, {
    ...headers,
    'Content-Range': `bytes ${start}-${end}/${body.length}`,
    'Content-Length': end - start + 1,
  })
  response.end(body.subarray(start, end + 1))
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

      if (extension === '.mp3')
        return sendAudio(response, body, request.headers.range)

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
