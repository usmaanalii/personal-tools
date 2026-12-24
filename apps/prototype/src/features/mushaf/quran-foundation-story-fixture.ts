import { qulPageSchema } from './mushaf-pages'
import { createQuranFoundationSource } from './quran-foundation-source'
import { makeRetainedPageOne } from './quran-foundation.test-data'
import { surahNames } from './surah-names'

export const fixturePages = [1, 2, 3, 187, 302, 394, 604]

export function createFoundationStorySource(
  assetBaseUrl: string,
  pages: readonly number[] = fixturePages,
) {
  const endpoint = new URL('foundation-story-fixture/pages/1', document.baseURI)

  return createQuranFoundationSource(endpoint.href, async (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const number = Number(url.pathname.split('/').at(-1)?.match(/\d+/)?.[0])

    if (!pages.includes(number)) return new Response(null, { status: 404 })

    const directory = new URL(assetBaseUrl, document.baseURI)
    if (url.hostname === 'verses.quran.foundation')
      return fetch(new URL(`p${number}.woff2`, directory), options)

    const response = await fetch(new URL(`p${number}.json`, directory), options)
    if (!response.ok) return response

    const qul = qulPageSchema.parse(await response.json())
    const fontSha256 = qul.fontIntegrity.slice('sha256-'.length)

    // Use synthetic page-one records and permitted QUL glyph/font pairs.
    if (number === 1)
      return Response.json({
        ...makeRetainedPageOne('كَلِمَةٌ'),
        number,
        fontSha256,
      })

    const lines = qul.lines.flatMap((line, index) =>
      line.type === 'ayah'
        ? [
            {
              number: index + 1,
              tokens: line.tokens.map(({ ref, text, glyph }) =>
                ref
                  ? { kind: 'word', reference: ref, arabic: text, glyph }
                  : {
                      kind: 'end',
                      glyph,
                      verseNumber: Number(
                        text.replace(/[٠-٩]/g, (digit) =>
                          String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)),
                        ),
                      ),
                    },
              ),
            },
          ]
        : [],
    )
    const decorations = qul.lines.flatMap((line, index) => {
      const number = index + 1
      if (line.type === 'surah_name')
        return [{ number, kind: 'heading', arabic: surahNames[line.surah - 1] }]
      if (line.type === 'basmallah') return [{ number, kind: 'basmallah' }]
      return []
    })
    return Response.json({ number, fontSha256, lines, decorations })
  })
}
