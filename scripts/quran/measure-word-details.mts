import { createQuranHandler } from '../../supabase/functions/quran-reader/handler.ts'
import { createBundledLaneReader } from '../../supabase/functions/quran-reader/bundled-lane.ts'
import { createBundledMufradatReader } from '../../supabase/functions/quran-reader/bundled-mufradat.ts'

const origin = 'https://usmaanalii.github.io'
const samples = 40
let tokenCalls = 0
let contentCalls = 0
let optionalSourceCalls = 0

const unexpectedSourceRead = async () => {
  optionalSourceCalls++
  throw new Error('Required-only requests must not read optional sources')
}

globalThis.fetch = async (input) => {
  const url = new URL(String(input))
  if (url.pathname === '/oauth2/token') {
    tokenCalls++
    return Response.json({ access_token: 'fixture', expires_in: 3600 })
  }
  const verseKey = url.pathname.split('/').at(-1)
  if (verseKey !== '1:1' && verseKey !== '2:282')
    throw new Error(`Unexpected provider URL ${url}`)
  contentCalls++
  return Response.json({
    verse: {
      verse_key: verseKey,
      verse_number: verseKey === '1:1' ? 1 : 282,
      words: Array.from(
        { length: verseKey === '1:1' ? 4 : 128 },
        (_, index) => ({
          position: index + 1,
          text_uthmani: 'بِسْمِ',
          char_type_name: 'word',
          translation: { text: 'In the name', language_name: 'english' },
        }),
      ),
    },
  })
}

for (const query of [
  'chapter=1&verse=1&position=1',
  'chapter=2&verse=282&position=128',
]) {
  tokenCalls = 0
  contentCalls = 0
  optionalSourceCalls = 0
  const handler = createQuranHandler({
    clientId: 'fixture',
    clientSecret: 'fixture',
    environment: 'prelive',
    origins: [origin],
    readMorphology: unexpectedSourceRead,
    lane: createBundledLaneReader(unexpectedSourceRead),
    mufradat: createBundledMufradatReader(unexpectedSourceRead),
  })
  const timings = []
  let bytes = 0
  for (let index = 0; index <= samples; index++) {
    const start = performance.now()
    const response = await handler(
      new Request(
        `https://edge.example/quran-reader/v2/word-details?${query}`,
        {
          headers: { Origin: origin },
        },
      ),
    )
    const body = await response.arrayBuffer()
    if (response.status !== 200)
      throw new Error(
        `Unexpected ${response.status}: ${new TextDecoder().decode(body)}`,
      )
    bytes = body.byteLength
    timings.push(performance.now() - start)
  }
  const firstMs = timings.shift()
  timings.sort((a, b) => a - b)
  if (tokenCalls !== 1 || contentCalls !== samples + 1 || optionalSourceCalls)
    throw new Error(
      `Unexpected call counts: ${tokenCalls} token, ${contentCalls} content`,
    )
  console.log(
    JSON.stringify({
      query,
      samples,
      firstMs,
      p50Ms: timings[Math.ceil(samples * 0.5) - 1],
      p95Ms: timings[Math.ceil(samples * 0.95) - 1],
      minMs: timings[0],
      maxMs: timings.at(-1),
      bytes,
      tokenCalls,
      contentCalls,
      optionalSourceCalls,
    }),
  )
}
