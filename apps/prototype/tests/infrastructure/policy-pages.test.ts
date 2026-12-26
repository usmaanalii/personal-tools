import { glob, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { expect, it, onTestFinished, vi } from 'vitest'

it('builds direct policy routes with the configured contact rendered as text', async () => {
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

  const [privacy, terms] = await Promise.all([
    readFile(join(outDir, 'privacy/index.html'), 'utf-8'),
    readFile(join(outDir, 'terms/index.html'), 'utf-8'),
  ])

  expect(privacy).toContain('<h1>Privacy Policy</h1>')
  expect(terms).toContain('<h1>Terms of Use</h1>')
  expect(privacy).toContain('Example &lt;Postal&gt; Address')
  expect(terms).toContain('Example &amp; Co')
  expect(privacy).toContain('mailto:test@example.org')
})

it('publishes only current reader, study, account and coverage pages by default', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'prototype-routes-'))
  onTestFinished(() => rm(outDir, { recursive: true, force: true }))

  await build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } })

  const pages = await Array.fromAsync(glob('**/index.html', { cwd: outDir }))

  expect(pages.toSorted()).toEqual([
    'index.html',
    'mushaf/index.html',
    'profile/index.html',
    'quran-data-coverage/index.html',
    'quran-hifz/index.html',
    'quran-vocabulary/index.html',
    'quran-vocabulary/library/index.html',
    'quran-vocabulary/search/index.html',
    'quran-vocabulary/surahs/index.html',
    'quran/index.html',
    'sign-in/index.html',
    'study-library/index.html',
  ])
})

it('requires public policies for the hosted Mushaf', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'prototype-policies-required-'))
  onTestFinished(() => rm(outDir, { recursive: true, force: true }))
  vi.stubEnv('VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE', undefined)
  vi.stubEnv('VITE_QURAN_COM_MUSHAF_HOSTED_URL', 'https://example.org/pages/1')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  await expect(
    build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } }),
  ).rejects.toThrow('The hosted Mushaf requires the public Prototype policies')
})
