import { z } from 'zod'
import { WordSchema } from '../../../../packages/api-contracts/src/quran-reading.ts'
import snapshot from '../../../../supabase/functions/quran-reader/assets/data/quran/foundation-chapters-1-2.json' with {
  type: 'json',
}

const words = z.array(WordSchema).parse(snapshot.words)

// Only the upstream provider is simulated. Deno has no outbound network permission.
globalThis.fetch = async (input) => {
  const url = new URL(input)

  if (url.href === 'https://prelive-oauth2.quran.foundation/oauth2/token')
    return Response.json({ access_token: 'fixture', expires_in: 3600 })

  const key = url.pathname.split('/').at(-1)
  const matches = words.filter(
    ({ chapter, verse }) => `${chapter}:${verse}` === key,
  )

  if (!url.pathname.includes('/verses/by_key/') || !matches.length)
    return new Response(null, { status: 404 })

  return Response.json({
    verse: {
      verse_key: key,
      verse_number: matches[0].verse,
      words: matches.map(({ arabic, position, meaning, transliteration }) => ({
        position,
        char_type_name: 'word',
        text_uthmani: arabic,
        translation: { text: meaning ?? '', language_name: 'english' },
        transliteration: { text: transliteration ?? '' },
      })),
    },
  })
}

await import('../../../../supabase/functions/quran-reader/index.ts')
