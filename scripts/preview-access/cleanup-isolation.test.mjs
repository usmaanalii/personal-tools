import assert from 'node:assert/strict'
import { hash } from 'node:crypto'
import test from 'node:test'
import { vocabulary } from './cleanup-features.mjs'
import {
  approved,
  deletion,
  name,
  providers,
  registration,
  secrets,
} from './test-utils/cleanup.mjs'

test('skips disabled Vocabulary even if another feature requests cleanup', async (t) => {
  for (const enabled of [undefined, 'false', '1']) {
    const { run, writes } = providers(t, [registration(1)], {
      settings: {
        QA_VOCABULARY_CLEANUP: enabled,
        QA_VOCABULARY_PERMANENT_ORIGINS: undefined,
        QA_SAMPLE_CLEANUP: 'true',
      },
    })

    await run()

    assert.deepEqual(writes(), [])
  }
})

function sampleFeature(overrides = {}) {
  return {
    id: 'sample',
    flag: 'VITE_SAMPLE',
    secret: 'SAMPLE_ORIGINS',
    emptyValue: ',',
    ...overrides,
  }
}

test('rejects features sharing a switch, flag or secret before any write, even when one is disabled', async (t) => {
  for (const conflict of [
    { id: vocabulary.id },
    { flag: vocabulary.flag },
    { secret: vocabulary.secret },
  ]) {
    const { run, writes } = providers(t, [registration(1)], {
      features: [vocabulary, sampleFeature(conflict)],
    })

    await assert.rejects(run, /Conflicting preview features/)

    assert.deepEqual(writes(), [])
  }
})

test('refuses the last removal without an explicit empty-list value', async (t) => {
  const closed = registration(1)
  const { run, writes } = providers(t, [closed], {
    features: [{ ...vocabulary, emptyValue: undefined }],
    baseline: '',
    value: closed.origin,
  })

  await assert.rejects(run, /Missing empty-list value/)

  assert.deepEqual(writes(), [])
})

test('reports the feature missing its QA digest while completing an independent cleanup', async (t) => {
  const closed = registration(1)
  const { run, writes } = providers(t, [closed], {
    features: [sampleFeature(), vocabulary],
    settings: {
      QA_SAMPLE_CLEANUP: 'true',
      QA_SAMPLE_PERMANENT_ORIGINS: 'none',
    },
  })

  await assert.rejects(run, { message: 'sample: Expected one QA digest' })

  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name, value: approved }]],
    ['DELETE', deletion(closed.flag.id), undefined],
  ])
})

function sharedPreview(t, { vocabularyEnabled, failOnce }) {
  const closed = registration(1)
  const feature = sampleFeature()
  const flag = {
    ...closed.flag,
    key: feature.flag,
    id: 'sample_flag',
    comment: `qa-${feature.id} #${closed.pr.number} ${closed.origin}`,
  }

  const { run, writes } = providers(t, [closed], {
    features: [vocabulary, feature],
    settings: {
      QA_SAMPLE_CLEANUP: 'true',
      QA_SAMPLE_PERMANENT_ORIGINS: 'none',
      QA_VOCABULARY_CLEANUP: vocabularyEnabled,
    },
    extra: [flag],
    otherSecrets: [
      { name: feature.secret, value: hash('sha256', closed.origin) },
    ],
    failOnce,
  })

  return { run, writes, closed, feature, flag }
}

test('cleans only the selected feature when two features share a closed PR and origin', async (t) => {
  const { run, writes, feature, flag } = sharedPreview(t, {
    vocabularyEnabled: 'false',
  })

  await run()

  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name: feature.secret, value: feature.emptyValue }]],
    ['DELETE', deletion(flag.id), undefined],
  ])
})

test('retries only the refused deletion after both features lose their shared preview', async (t) => {
  const { run, writes, closed, feature, flag } = sharedPreview(t, {
    vocabularyEnabled: 'true',
    failOnce: 'DELETE',
  })

  await assert.rejects(run, {
    message: 'vocabulary: Vercel DELETE failed (HTTP 403)',
  })
  await run()

  const retry = ['DELETE', deletion(closed.flag.id), undefined]
  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name, value: approved }]],
    retry,
    ['POST', secrets, [{ name: feature.secret, value: feature.emptyValue }]],
    ['DELETE', deletion(flag.id), undefined],
    retry,
  ])
})
