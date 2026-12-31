import { glob, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, createServer } from 'vite'
import { expect, it, onTestFinished, vi } from 'vitest'

it('builds policy pages linking to Quran Word Sources with escaped contact details and a Quran Foundation credit in Terms', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'prototype-policies-'))
  onTestFinished(() => rm(outDir, { recursive: true, force: true }))
  vi.stubEnv('VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE', '2026-12-09')
  vi.stubEnv(
    'PROTOTYPE_POLICY_CONTACT',
    JSON.stringify({
      operator: 'Example & Co',
      email: 'test@example.org',
      address: 'Example <Postal> Address',
    }),
  )
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  await build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } })

  const [privacy, terms, investigation] = await Promise.all([
    readFile(join(outDir, 'privacy/index.html'), 'utf-8'),
    readFile(join(outDir, 'terms/index.html'), 'utf-8'),
    readFile(join(outDir, 'quran-translation-grammar/index.html'), 'utf-8'),
  ])

  expect(privacy).toContain('<h1>Privacy Policy</h1>')
  expect(terms).toContain('<h1>Terms of Use</h1>')
  expect(investigation).toContain('<title>Quran Word Sources</title>')
  expect(privacy).toContain(
    'href="../quran-translation-grammar/">Quran Word Sources</a>',
  )
  expect(terms).toContain(
    'href="../quran-translation-grammar/">Quran Word Sources</a>',
  )
  expect(terms).toContain(
    'Quran data provided by <a href="https://quran.foundation/">Quran Foundation</a>.',
  )
  expect(terms).toContain('Quranic Universal Library')
  expect(privacy).toContain('Example &lt;Postal&gt; Address')
  expect(terms).toContain('Example &amp; Co')
  expect(privacy).toContain('mailto:test@example.org')
})

it('builds every default entry with the opening status before JavaScript runs', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'prototype-routes-'))
  onTestFinished(() => rm(outDir, { recursive: true, force: true }))

  await build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } })

  const pages = await Array.fromAsync(glob('**/index.html', { cwd: outDir }))
  const entries = await Promise.all(
    pages.map((path) => readFile(join(outDir, path), 'utf-8')),
  )

  expect(pages.toSorted()).toEqual([
    'digitalkhatt/index.html',
    'hifdh-companion/index.html',
    'hifz-revision-planner/index.html',
    'index.html',
    'mushaf-reader/index.html',
    'profile/index.html',
    'qul-resource-browser/index.html',
    'quran-com-content-explorer/index.html',
    'quran-questions-recall/index.html',
    'quran-translation-grammar/index.html',
    'quran-vocabulary-tracker/index.html',
    'quran-vocabulary-tracker/library/index.html',
    'quran-vocabulary-tracker/search/index.html',
    'quran-vocabulary-tracker/surahs/index.html',
    'quran-word-root-coverage/index.html',
    'recitation-library/index.html',
    'recitation-trial/index.html',
    'sign-in/index.html',
    'tilawa-lab/index.html',
  ])

  for (const entry of entries) {
    expect(entry).toContain('role="status">Opening…')
  }
})

it('serves the opening stylesheet before JavaScript runs in development', async () => {
  const server = await createServer({
    configLoader: 'runner',
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })

  onTestFinished(() => server.close())
  const page = await readFile('mushaf-reader/index.html', 'utf8')

  const html = await server.transformIndexHtml('/mushaf-reader/', page)

  expect(html.split('</head>')[0]).toContain('rel="stylesheet"')
})

it('requires public policies for the hosted Mushaf', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'prototype-policies-required-'))
  onTestFinished(() => rm(outDir, { recursive: true, force: true }))
  vi.stubEnv('VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE', undefined)
  vi.stubEnv('VITE_MUSHAF_READER_HOSTED_URL', 'https://example.org/pages/1')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  await expect(
    build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } }),
  ).rejects.toThrow('The hosted Mushaf requires the public Prototype policies')
})
