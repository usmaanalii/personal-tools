import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout } from 'node:timers/promises'
import type { createQuranHandler as BuildQuranHandler } from '../../supabase/functions/quran-reader/handler.ts'

const [checkout = process.cwd()] = process.argv.slice(2)
const handlerUrl = pathToFileURL(
  resolve(checkout, 'supabase/functions/quran-reader/handler.ts'),
)
const { createQuranHandler }: { createQuranHandler: typeof BuildQuranHandler } =
  await import(handlerUrl.href)
const origin = 'https://reader.example'

for (const workload of [
  { name: 'normal', hits: 20, delayMs: 0 },
  { name: 'empty', hits: 0, delayMs: 0 },
  { name: 'oversized', hits: 30, delayMs: 0 },
  { name: 'slow stages', hits: 20, delayMs: 150 },
]) {
  let tokens = 0
  let search = 0
  let chapters = 0
  let hydration = 0
  let active = 0
  let peakConcurrentHydrations = 0

  const currentFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const { pathname } = new URL(String(input))
    const signal = init?.signal ?? undefined
    signal?.throwIfAborted()

    if (pathname === '/oauth2/token') {
      tokens++
      return Response.json({ access_token: 'fixture', expires_in: 3600 })
    }

    if (pathname === '/search/api/v1/search') {
      search++
      return Response.json({
        pagination: { current_page: 1, next_page: null, per_page: 20 },
        result: {
          verses: Array.from({ length: workload.hits }, (_, index) => ({
            result_type: 'ayah',
            key: `2:${index + 1}`,
          })),
        },
      })
    }

    if (pathname === '/content/api/v4/chapters') {
      chapters++
      if (workload.delayMs)
        await setTimeout(workload.delayMs, undefined, { signal })
      return Response.json({
        chapters: [
          {
            id: 2,
            name_simple: 'Al-Baqarah',
            name_arabic: 'البقرة',
            translated_name: { name: 'The Cow' },
            verses_count: 286,
            revelation_place: 'madinah',
          },
        ],
      })
    }

    const verse = /^\/content\/api\/v4\/verses\/by_key\/2:(\d+)$/u.exec(
      pathname,
    )?.[1]
    if (!verse) throw new Error(`Unexpected fixture path ${pathname}`)

    hydration++
    active++
    peakConcurrentHydrations = Math.max(peakConcurrentHydrations, active)
    try {
      if (workload.delayMs)
        await setTimeout(workload.delayMs, undefined, { signal })
      return Response.json({
        verse: {
          verse_number: Number(verse),
          text_uthmani: 'نص',
          translations: [{ resource_id: 85, text: 'Fixture translation' }],
        },
      })
    } finally {
      active--
    }
  }

  try {
    const handle = createQuranHandler({
      clientId: 'fixture',
      clientSecret: 'fixture',
      environment: 'prelive',
      origins: [origin],
      timeoutMs: 250,
    })
    const start = performance.now()
    const response = await handle(
      new Request(
        'https://edge.example/quran-reader/v3/search?query=mercy&language=english',
        {
          headers: { Origin: origin },
        },
      ),
    )
    const bytes = (await response.arrayBuffer()).byteLength
    console.log(
      JSON.stringify({
        workload: workload.name,
        status: response.status,
        elapsedMs: Number((performance.now() - start).toFixed(1)),
        bytes,
        tokens,
        search,
        chapters,
        hydration,
        peakConcurrentHydrations,
      }),
    )
  } finally {
    globalThis.fetch = currentFetch
  }
}
