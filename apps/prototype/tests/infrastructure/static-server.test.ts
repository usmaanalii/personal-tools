import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { expect, it, onTestFinished } from 'vitest'
import { createStaticServer } from '../../../../scripts/pages-preview/static-server.mjs'

async function startPreview(gzip: boolean) {
  const dist = await mkdtemp(join(tmpdir(), 'prototype-static-'))
  onTestFinished(() => rm(dist, { recursive: true, force: true }))
  const server = createStaticServer(dist, { gzip })
  onTestFinished(async () => {
    if (!server.listening) return
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()

  if (!address || typeof address === 'string')
    throw new Error('Expected a TCP address')

  const base = `http://127.0.0.1:${address.port}/personal-tools/`

  return { base, dist }
}

it('serves the requested MP3 bytes as partial audio for seeking', async () => {
  const { base, dist } = await startPreview(true)
  await writeFile(join(dist, 'sample.mp3'), 'abcdef')

  const response = await fetch(`${base}sample.mp3`, {
    headers: { Range: 'bytes=1-3' },
  })

  expect(response.status).toBe(206)
  expect(response.headers.get('Content-Type')).toBe('audio/mpeg')
  expect(response.headers.get('Content-Range')).toBe('bytes 1-3/6')
  expect(response.headers.get('Content-Length')).toBe('3')
  expect(await response.text()).toBe('bcd')
})

it.each([false, true])(
  'serves HTML under the deployment prefix and returns 404 for missing pages (gzip %s)',
  async (gzip) => {
    const { base, dist } = await startPreview(gzip)
    await writeFile(join(dist, 'index.html'), '<h1>Built homepage</h1>')

    const homepage = await fetch(base)

    expect(homepage.status).toBe(200)
    expect(homepage.headers.get('Content-Encoding')).toBe(gzip ? 'gzip' : null)
    expect(await homepage.text()).toContain('Built homepage')
    expect((await fetch(`${base}missing-page/`)).status).toBe(404)
  },
)

it('returns 404 for an encoded path outside the built directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'prototype-static-'))
  onTestFinished(() => rm(directory, { recursive: true, force: true }))
  const dist = join(directory, 'dist')
  await mkdir(dist)
  await writeFile(join(directory, 'outside.txt'), 'outside the build')
  const server = createStaticServer(dist)
  onTestFinished(async () => {
    if (!server.listening) return
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()

  if (!address || typeof address === 'string')
    throw new Error('Expected a TCP address')

  const response = await fetch(
    `http://127.0.0.1:${address.port}/personal-tools/..%2Foutside.txt`,
  )

  expect(response.status).toBe(404)
})

it('serves the recognition module and WebAssembly binary with browser-loadable media types', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'prototype-runtime-'))
  onTestFinished(() => rm(dist, { recursive: true, force: true }))
  const server = createStaticServer(dist)
  onTestFinished(() => server[Symbol.asyncDispose]())

  await Promise.all(
    ['runtime.mjs', 'runtime.wasm'].map((file) =>
      writeFile(join(dist, file), ''),
    ),
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()

  if (!address || typeof address === 'string')
    throw new Error('Expected a TCP address')

  const base = `http://127.0.0.1:${address.port}/personal-tools/`

  const [module, binary] = await Promise.all([
    fetch(base + 'runtime.mjs'),
    fetch(base + 'runtime.wasm'),
  ])

  expect.soft(module.headers.get('Content-Type')).toBe('text/javascript')
  expect(binary.headers.get('Content-Type')).toBe('application/wasm')
})
