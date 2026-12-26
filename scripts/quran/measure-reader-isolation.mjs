import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createBundledLaneReader } from '../../supabase/functions/quran-reader/bundled-lane.ts'
import { createReaderHandler } from '../../supabase/functions/quran-reader/reader-http.ts'
import {
  laneCollectionPath,
  versePagePath,
} from '../../supabase/functions/quran-reader/routes.ts'

const workload = process.argv[2]
assert.ok(
  ['verse', 'lane', 'mixed'].includes(workload),
  'Choose verse, lane or mixed',
)
const origin = 'https://reader.example'
const paths = {
  verse: versePagePath.replace('{chapter}', '1'),
  lane: `${laneCollectionPath}?root=كتب`,
}
const routes = Object.keys(paths).filter(
  (route) => workload === 'mixed' || route === workload,
)
let assetReads = 0
let verseReads = 0

async function readVersePage() {
  verseReads++

  return {
    verses: [{ number: 1, arabic: 'بِسْمِ', translationHtml: 'In the name' }],
    translationName: 'Fixture',
    nextPage: null,
  }
}

const handler = createReaderHandler({
  origins: [origin],
  ...(routes.includes('verse') && { readVersePage }),
  ...(routes.includes('lane') && {
    lane: createBundledLaneReader((url) => {
      assetReads++

      return readFile(url)
    }),
  }),
})

function buildRequest(route) {
  return new Request(`${origin}/functions/v1/quran-reader/${paths[route]}`, {
    headers: { origin },
  })
}

async function measure(route, handle) {
  const request = buildRequest(route)
  const start = performance.now()
  const response = await handle(request)
  const body = await response.bytes()
  const ms = performance.now() - start

  assert.equal(response.status, 200, route)
  const page = JSON.parse(new TextDecoder().decode(body))
  assert.ok(page.items.length > 0, route)

  if (route === 'lane')
    assert.ok(['available', 'ambiguous'].includes(page.status), page.status)

  return {
    route,
    ms,
    bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex'),
  }
}

function summarise([first, ...warm]) {
  assert.ok(
    warm.every((sample) => sample.sha256 === first.sha256),
    first.route,
  )
  const times = warm.map((sample) => sample.ms).sort((a, b) => a - b)
  const percentile = (fraction) => times[Math.ceil(times.length * fraction) - 1]

  return {
    firstMs: first.ms,
    warmSamples: times.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    bytes: first.bytes,
    sha256: first.sha256,
  }
}

async function probeLaneBurst() {
  const options = { origins: [origin], readVersePage }
  const shared = createReaderHandler({
    ...options,
    lane: createBundledLaneReader(readFile),
  })
  const separate = createReaderHandler(options)
  const before = verseReads
  const admitted = 58

  for (let attempt = 0; attempt < admitted; attempt++) {
    await measure('lane', shared)
  }

  const overflow = await Promise.all([
    shared(buildRequest('lane')),
    shared(buildRequest('lane')),
  ])

  const [first, second, control] = await Promise.all([
    shared(buildRequest('verse')),
    shared(buildRequest('verse')),
    separate(buildRequest('verse')),
  ])

  const limited = await shared(buildRequest('verse'))

  return {
    successfulLaneReads: admitted,
    rejectedLaneStatuses: overflow.map((response) => response.status),
    sharedVerseStatuses: [first.status, second.status, limited.status],
    retryAfter: limited.headers.get('retry-after'),
    separateVerseStatus: control.status,
    verseReads: verseReads - before,
  }
}

const startCpu = process.cpuUsage()
const samples = []

for (let round = 0; round < 30; round++) {
  samples.push(
    ...(await Promise.all(routes.map((route) => measure(route, handler)))),
  )
}

const cpu = process.cpuUsage(startCpu)
console.log(
  JSON.stringify({
    workload,
    cpuMs: (cpu.user + cpu.system) / 1000,
    maxRssKiB: process.resourceUsage().maxRSS,
    assetReads,
    verseReads,
    routes: Object.fromEntries(
      routes.map((route) => [
        route,
        summarise(samples.filter((sample) => sample.route === route)),
      ]),
    ),
    ...(workload === 'mixed' && { afterLaneBurst: await probeLaneBurst() }),
  }),
)
