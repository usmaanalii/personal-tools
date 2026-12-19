import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const root = process.argv[2]
const dataDirectory = process.argv[3]
const samples = Number(process.argv[4] ?? 40)
if (
  !root ||
  !dataDirectory ||
  !Number.isInteger(samples) ||
  samples < 2 ||
  samples > 50
) {
  throw new Error(
    'Usage: node --experimental-transform-types scripts/quran/measure-baseline.mts <checkout> <lane-data-directory> [warm-samples: 2–50]',
  )
}
const origin = 'https://usmaanalii.github.io'
const { createQuranHandler } = await import(
  pathToFileURL(`${root}/supabase/functions/quran-reader/handler.ts`).href
)
const { createBundledLaneReader } = await import(
  pathToFileURL(`${root}/supabase/functions/quran-reader/bundled-lane.ts`).href
)
const calls = { token: 0, content: 0, files: {} as Record<string, number> }
globalThis.fetch = async (input) => {
  const url = new URL(String(input))
  if (url.pathname === '/oauth2/token') {
    calls.token++
    return Response.json({ access_token: 'fixture', expires_in: 3600 })
  }
  if (/\/verses\/by_chapter\/(1|2)$/.test(url.pathname)) {
    calls.content++
    const longVerse = url.pathname.endsWith('/2')
    return Response.json({
      verses: [
        {
          verse_number: longVerse ? 282 : 1,
          text_uthmani: 'بِسْمِ',
          translations: [{ resource_id: 85, text: 'In the name' }],
          words: Array.from({ length: longVerse ? 128 : 1 }, (_, index) => ({
            position: index + 1,
            text_uthmani: 'بِسْمِ',
            char_type_name: 'word',
            translation: { text: 'In the name', language_name: 'english' },
          })),
        },
      ],
      pagination: { next_page: null },
    })
  }
  throw new Error(`Unexpected provider URL ${url}`)
}
const readAsset = async (url: URL) => {
  const name = url.pathname.split('/').slice(-2).join('/')
  calls.files[name] = (calls.files[name] ?? 0) + 1
  return readFile(url)
}
const lane = createBundledLaneReader(
  readAsset,
  pathToFileURL(`${dataDirectory.replace(/\/$/, '')}/`),
)
const makeHandler = () =>
  createQuranHandler({
    clientId: 'fixture',
    clientSecret: 'fixture',
    environment: 'prelive',
    origins: [origin],
    lane,
  })
const base = 'https://edge.example/functions/v1/quran-reader/'
for (const path of [
  'v2/verses?chapter=1&page=1',
  'v2/verses?chapter=2&page=15',
  'v2/dictionary?root=%D8%B3%D9%85%D9%88',
]) {
  const handler = makeHandler()
  const durations = []
  const before = structuredClone(calls)
  let bytes = 0
  let responseHash: string | undefined
  for (let i = 0; i <= samples; i++) {
    const start = performance.now()
    const response = await handler(
      new Request(base + path, { headers: { Origin: origin } }),
    )
    const body = await response.arrayBuffer()
    if (response.status !== 200)
      throw new Error(
        `${path} status ${response.status}: ${new TextDecoder().decode(body)}`,
      )
    bytes = body.byteLength
    durations.push(performance.now() - start)
    const hash = createHash('sha256').update(new Uint8Array(body)).digest('hex')
    if (responseHash && responseHash !== hash)
      throw new Error(`Response changed during ${path}`)
    responseHash = hash
  }
  const first = durations.shift()
  durations.sort((a, b) => a - b)
  const percentile = (p: number) => durations[Math.ceil(samples * p) - 1]
  console.log(
    JSON.stringify({
      root,
      path,
      samples,
      firstMs: first,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      minMs: durations[0],
      maxMs: durations.at(-1),
      bytes,
      responseHash,
      callsBefore: before,
      callsAfter: calls,
    }),
  )
}
