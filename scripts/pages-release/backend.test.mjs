import assert from 'node:assert/strict'
import test from 'node:test'
import { releaseBackend } from './backend.mjs'

const ref = 'abcdefghijklmnopqrst'
const config = {
  projectRef: ref,
  publicUrl: `https://${ref}.supabase.co`,
  accessToken: 'test-token',
  functions: [{ slug: 'quran-reader', verifyJwt: false }],
}

function buildReleaseIo(overrides = {}) {
  const calls = []
  const versionReads = []
  const io = {
    assertCurrent: async () => calls.push('current'),
    version: async (slug, options) => {
      versionReads.push({ slug, options })
      return calls.includes(slug) ? 2 : 1
    },
    deploy: async (slug) => calls.push(slug),
    record: (slug, version, outcome) =>
      calls.push(`${slug}@${version}: ${outcome}`),
    smoke: async () => calls.push('smoke'),
    ...overrides,
  }
  return { calls, versionReads, io }
}

test('records the Quran reader version as verified after hosted smoke', async () => {
  const { calls, versionReads, io } = buildReleaseIo()

  await releaseBackend(config, io)

  assert.deepEqual(calls, [
    'current',
    'quran-reader',
    'smoke',
    'quran-reader@2: verified',
  ])
  assert.deepEqual(versionReads, [
    { slug: 'quran-reader', options: { allowMissing: true } },
    { slug: 'quran-reader', options: { verifyJwt: false } },
  ])
})

test('retains the original deployment for an unchanged verified Reader version', async () => {
  const { calls, io } = buildReleaseIo({
    version: async () => 7,
    deploy: async () => true,
  })

  await releaseBackend(config, io)

  assert.deepEqual(calls, [
    'current',
    'smoke',
    'quran-reader@7: verified unchanged bundle, retain earlier deployment',
  ])
})

test('rejects an unavailable function version after deployment', async () => {
  const { calls, io } = buildReleaseIo({ version: async () => undefined })
  await assert.rejects(
    releaseBackend(config, io),
    /Unverified quran-reader deployment version/,
  )
  assert.deepEqual(calls, [
    'current',
    'quran-reader',
    'quran-reader@undefined: verification failed',
  ])
})

test('rejects the same version without explicit confirmation that the bundle matches', async () => {
  const { calls, io } = buildReleaseIo({ version: async () => 1 })
  await assert.rejects(
    releaseBackend(config, io),
    /Unverified quran-reader deployment version/,
  )
  assert.deepEqual(calls, [
    'current',
    'quran-reader',
    'quran-reader@1: verification failed',
  ])
})

test('rejects missing credentials or a mismatched project', async () => {
  for (const change of [
    { accessToken: '' },
    { projectRef: '' },
    { publicUrl: 'https://wrong.supabase.co' },
  ]) {
    await assert.rejects(
      releaseBackend({ ...config, ...change }, {}),
      /deployment credentials or target/,
    )
  }
})
