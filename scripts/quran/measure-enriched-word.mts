import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createQuranHandler } from '../../supabase/functions/quran-reader/handler.ts'
import { createBundledLaneReader } from '../../supabase/functions/quran-reader/bundled-lane.ts'
import { createBundledMufradatReader } from '../../supabase/functions/quran-reader/bundled-mufradat.ts'
import { importCorpus } from '../../supabase/functions/quran-reader/assets/scripts/quran-data/corpus.ts'

const laneDirectory = process.argv[2]
const mufradatDirectory = process.argv[3]
if (!laneDirectory || !mufradatDirectory)
  throw new Error(
    'Pass absolute paths to the generated Lane and Mufradat directories',
  )
const origin = 'https://usmaanalii.github.io'
const calls = {
  token: 0,
  content: 0,
  morphology: 0,
  assets: {} as Record<string, number>,
}
const grammar = importCorpus(
  '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
).chapters['1']
globalThis.fetch = async (input) => {
  const url = new URL(String(input))
  if (url.pathname === '/oauth2/token') {
    calls.token++
    return Response.json({ access_token: 'fixture', expires_in: 3600 })
  }
  if (!url.pathname.endsWith('/verses/by_key/1:1'))
    throw new Error(url.toString())
  calls.content++
  return Response.json({
    verse: {
      verse_key: '1:1',
      verse_number: 1,
      words: [
        {
          position: 1,
          text_uthmani: 'بِسْمِ',
          char_type_name: 'word',
          translation: { text: 'In the name', language_name: 'english' },
        },
      ],
    },
  })
}
const readAsset = async (url: URL) => {
  const key = url.pathname.split('/').slice(-2).join('/')
  calls.assets[key] = (calls.assets[key] ?? 0) + 1
  return readFile(url)
}
const lane = createBundledLaneReader(
  readAsset,
  pathToFileURL(`${laneDirectory.replace(/\/$/, '')}/`),
)
const mufradat = createBundledMufradatReader(
  readAsset,
  pathToFileURL(`${mufradatDirectory.replace(/\/$/, '')}/`),
)
const handler = createQuranHandler({
  clientId: 'fixture',
  clientSecret: 'fixture',
  environment: 'prelive',
  origins: [origin],
  lane,
  mufradat,
  readMorphology: async () => {
    calls.morphology++
    return grammar
  },
})
const timings = []
let bytes = 0
let statuses: unknown
for (let i = 0; i < 41; i++) {
  const start = performance.now()
  const response = await handler(
    new Request(
      'https://edge.example/quran-reader/v3/chapters/1/verses/1/words/1?include=grammar,lane,mufradat',
      { headers: { Origin: origin } },
    ),
  )
  const raw = await response.arrayBuffer()
  timings.push(performance.now() - start)
  if (response.status !== 200) throw new Error(new TextDecoder().decode(raw))
  bytes = raw.byteLength
  const result = JSON.parse(new TextDecoder().decode(raw))
  statuses = {
    grammar: result.grammar.result.status,
    lane: result.lane.status,
    mufradat: result.mufradat.status,
  }
  if (Object.values(statuses).some((status) => status !== 'available'))
    throw new Error(`Unexpected source outcomes: ${JSON.stringify(statuses)}`)
}
if (calls.token !== 1 || calls.content !== 41 || calls.morphology !== 41)
  throw new Error('Unexpected provider or morphology call count')
if (
  Object.keys(calls.assets).length !== 6 ||
  Object.values(calls.assets).some((count) => count !== 1)
)
  throw new Error(`Unexpected asset reads: ${JSON.stringify(calls.assets)}`)
const first = timings.shift()
timings.sort((a, b) => a - b)
console.log(
  JSON.stringify({
    firstMs: first,
    p50: timings[19],
    p95: timings[37],
    bytes,
    statuses,
    calls,
  }),
)
