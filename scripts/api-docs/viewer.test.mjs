import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { assertOpenApiStructure } from './validate.mts'

const build = fileURLToPath(new URL('./build-viewer.mjs', import.meta.url))
const preview = fileURLToPath(new URL('./preview.mjs', import.meta.url))
const generate = fileURLToPath(new URL('./generate.mts', import.meta.url))

test('builds a self-contained full reference with the original OpenAPI JSON', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-docs-viewer-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const output = join(directory, 'dist', 'openapi-local', 'full', 'api-docs')
  const spec = execFileSync(process.execPath, [generate, 'full'], {
    encoding: 'utf8',
  })

  execFileSync(process.execPath, [build, 'full'], { cwd: directory })

  const files = (await readdir(output)).sort()
  assert.deepEqual(files, [
    'index.html',
    'openapi.json',
    'scalar.LICENSE',
    'scalar.js',
    'viewer.js',
  ])
  assert.equal(await readFile(join(output, 'openapi.json'), 'utf8'), spec)
  const html = await readFile(join(output, 'index.html'), 'utf8')
  assert.match(html, /src="\.\/scalar\.js"/)
  assert.match(html, /src="\.\/viewer\.js"/)
  assert.doesNotMatch(html, /(?:href|src)="https?:/)
})

test('builds the public candidate without private operations or live client controls', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-docs-candidate-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const output = join(
    directory,
    'dist',
    'openapi-local',
    'public-candidate',
    'api-docs',
  )

  execFileSync(process.execPath, [build, 'public-candidate'], {
    cwd: directory,
  })
  const { paths } = JSON.parse(
    await readFile(join(output, 'openapi.json'), 'utf8'),
  )
  const script = await readFile(join(output, 'viewer.js'), 'utf8')
  const html = await readFile(join(output, 'index.html'), 'utf8')
  const config = runInNewContext(script, {
    Scalar: { createApiReference: (_selector, options) => options },
  })

  assert.ok(paths['/functions/v1/quran-reader/v2/chapters'].get)
  assert.equal(paths['/functions/v1/account-deletion'], undefined)
  assert.equal(
    paths['/functions/v1/prototype-quran-vocabulary-learning'],
    undefined,
  )
  assert.equal(config.url, './openapi.json')
  assert.equal(config.documentDownloadType, 'direct')
  assert.equal(config.hideTestRequestButton, true)
  assert.equal(config.hideClientButton, true)
  assert.equal(config.hideOpenInAiLinks, true)
  assert.equal(config.showDeveloperTools, 'never')
  assert.equal(config.agent.disabled, true)
  assert.equal(config.telemetry, false)
  assert.equal(config.proxyUrl, undefined)
  assert.match(html, /connect-src 'self'/)
})

test('adds only the approved reference to the Pages artifact with its source revision', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-docs-pages-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const output = join(directory, 'apps', 'prototype', 'dist', 'api-docs')
  const revision = 'b'.repeat(40)
  const { paths: approvedPaths } = JSON.parse(
    execFileSync(process.execPath, [generate, 'public-candidate']),
  )

  execFileSync(process.execPath, [build, 'pages', revision], {
    cwd: directory,
  })

  const spec = await readFile(join(output, 'openapi.json'), 'utf8')
  const document = JSON.parse(spec)
  await assertOpenApiStructure(spec)
  assert.equal(document.openapi, '3.1.0')
  assert.ok(document.info.description.includes(revision))
  assert.deepEqual(document.paths, approvedPaths)
  assert.equal(Object.keys(document.paths).length, 13)
  assert.ok(
    Object.values(document.paths).every(
      (path) =>
        Object.keys(path).length === 1 &&
        path.get?.security?.length === 0 &&
        path.get.responses[200],
    ),
  )
  assert.equal(document.components?.securitySchemes, undefined)
  assert.equal(
    execFileSync(process.execPath, [generate, 'pages', revision], {
      encoding: 'utf8',
    }),
    spec,
  )
})

test('generates and serves a selected reference under the Pages base path', {
  timeout: 10_000,
}, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-docs-preview-'))
  const server = spawn(process.execPath, [preview, 'public-candidate'], {
    cwd: directory,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exited = once(server, 'exit')
  const lines = createInterface({ input: server.stdout })
  t.after(async () => {
    server.kill()
    await exited
    await rm(directory, { recursive: true, force: true })
  })

  const url = await Promise.race([
    once(lines, 'line').then(([line]) => new URL(line)),
    exited.then(([code]) => {
      throw new Error(`Preview exited with status ${code}`)
    }),
  ])
  const page = await fetch(url)
  const spec = await fetch(new URL('openapi.json', url))

  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/personal-tools/api-docs/')
  assert.equal(page.status, 200)
  assert.match(
    await page.text(),
    /<title>Personal Tools Edge Functions<\/title>/,
  )
  assert.equal(spec.status, 200)
  assert.match(spec.headers.get('content-type'), /application\/json/)
  assert.match((await spec.json()).info.description, /Public read-only subset/)
})
