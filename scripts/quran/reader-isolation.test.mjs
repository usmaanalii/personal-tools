import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

function measure(workload) {
  const script = fileURLToPath(
    new URL('./measure-reader-isolation.mjs', import.meta.url),
  )

  return JSON.parse(
    execFileSync(process.execPath, [script, workload], { encoding: 'utf8' }),
  )
}

test('paired reads return the same verse and Lane bodies as separate runs and report costs per workload', () => {
  const verse = measure('verse')
  const lane = measure('lane')

  const mixed = measure('mixed')

  assert.equal(verse.assetReads, 0)
  assert.ok(lane.assetReads > 0)
  assert.equal(mixed.assetReads, lane.assetReads)
  assert.equal(lane.verseReads, 0)
  assert.equal(verse.verseReads, 30)
  assert.equal(mixed.verseReads, 30)

  for (const report of [verse, lane, mixed]) {
    assert.ok(report.cpuMs > 0)
    assert.ok(report.maxRssKiB > 0)
  }

  for (const [route, single] of [
    ['verse', verse],
    ['lane', lane],
  ]) {
    const result = mixed.routes[route]

    assert.equal(result.warmSamples, 29)
    assert.ok(result.firstMs > 0)
    assert.ok(result.p95Ms >= result.p50Ms && result.p50Ms > 0)
    assert.ok(result.bytes > 0)
    assert.equal(result.bytes, single.routes[route].bytes)
    assert.match(result.sha256, /^[a-f0-9]{64}$/)
    assert.equal(result.sha256, single.routes[route].sha256)
  }
})

test('a 60-request Lane burst leaves two verse reads before the shared limit and the separate reader still returns 200', () => {
  const { afterLaneBurst } = measure('mixed')

  assert.deepEqual(afterLaneBurst, {
    successfulLaneReads: 58,
    rejectedLaneStatuses: [429, 429],
    sharedVerseStatuses: [200, 200, 429],
    retryAfter: '60',
    separateVerseStatus: 200,
    verseReads: 3,
  })
})
