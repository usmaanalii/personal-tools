import { mkdtemp, readFile, rm } from 'node:fs/promises'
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

it.each(['true', undefined])(
  'requires public policies for the hosted Mushaf with preview flag %s',
  async (previewFlag) => {
    const outDir = await mkdtemp(join(tmpdir(), 'prototype-policies-required-'))
    onTestFinished(() => rm(outDir, { recursive: true, force: true }))
    vi.stubEnv('VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE', undefined)
    vi.stubEnv('VITE_QURAN_COM_MUSHAF_PREVIEW', previewFlag)
    vi.stubEnv(
      'VITE_QURAN_COM_MUSHAF_HOSTED_URL',
      'https://example.org/pages/1',
    )
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })

    await expect(
      build({ configLoader: 'runner', logLevel: 'silent', build: { outDir } }),
    ).rejects.toThrow(
      'The hosted Mushaf requires the public Prototype policies',
    )
  },
)
