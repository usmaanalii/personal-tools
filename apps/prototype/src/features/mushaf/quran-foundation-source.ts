import {
  mushafPageNumberSchema,
  mushafPageSchema,
  qcfV2PageCount,
} from '@scratch-pages/api-contracts/quran-com-mushaf'
import {
  loadVerifiedFont,
  type MushafLine,
  type MushafSource,
  type MushafToken,
  readableArabic,
  wordReferenceSchema,
} from './mushaf-source'
import {
  parsePageOne,
  parseRetainedPageOne,
} from './quran-foundation-opening-page'

const pageOneFontDigest = 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo='
const fontDirectory =
  'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'

function openingLines(
  lines: ReturnType<typeof parseRetainedPageOne>,
): MushafLine[] {
  return [
    {
      type: 'surah_name',
      number: 1,
      centered: true,
      text: 'سُورَةُ الْفَاتِحَةِ',
    },
    ...lines.map(
      ({ number, tokens }): MushafLine => ({
        type: 'ayah',
        number,
        centered: true,
        tokens: tokens.map(({ ref, glyph, text }) => ({
          ref: wordReferenceSchema.nullable().parse(ref),
          glyph,
          text,
        })),
      }),
    ),
  ]
}

function parseEditionPage(payload: unknown, number: number) {
  const page = mushafPageSchema.parse(payload)
  if (page.number !== number)
    throw new Error('Unexpected Quran Foundation page')

  if (number === 1)
    return {
      lines: openingLines(parseRetainedPageOne(page)),
      digest: page.fontSha256,
    }

  const seenWords = new Set<string>()
  const lines = page.lines.map((line): MushafLine => {
    if (line.tokens.length === 0)
      throw new Error('Missing Quran Foundation line tokens')

    return {
      type: 'ayah',
      number: line.number,
      centered: number <= 2 || line.tokens.length === 1,
      tokens: line.tokens.map((token): MushafToken => {
        if (token.kind === 'end')
          return {
            ref: null,
            glyph: token.glyph,
            text: String(token.verseNumber),
          }

        const ref = wordReferenceSchema.parse(token.reference)
        if (
          Number(ref.split(':')[0]) > 114 ||
          !readableArabic.test(token.arabic) ||
          seenWords.has(ref)
        ) {
          throw new Error('Invalid Quran Foundation word mapping')
        }
        seenWords.add(ref)
        return { ref, glyph: token.glyph, text: token.arabic }
      }),
    }
  })
  for (const line of page.decorations ?? []) {
    if (line.kind === 'heading') {
      if (!readableArabic.test(line.arabic))
        throw new Error('Missing readable Quran Foundation heading')
      lines.push({
        type: 'surah_name',
        number: line.number,
        centered: true,
        text: `سُورَةُ ${line.arabic}`,
      })
    } else {
      lines.push({ type: 'basmallah', number: line.number, centered: true })
    }
  }

  lines.sort((a, b) => a.number - b.number)
  const lineLimit = number === 2 ? 8 : 15
  if (
    seenWords.size === 0 ||
    lines.some(
      (line, index) =>
        line.number > lineLimit || lines[index - 1]?.number === line.number,
    )
  ) {
    throw new Error('Invalid Quran Foundation line layout')
  }

  return { lines, digest: page.fontSha256 }
}

/**
 * Use the configured Quran Foundation delivery path. A hosted URL ending in
 * /pages/1 enables the numbered edition. Omit it to use the local preview when
 * no hosted URL is configured.
 */
export function createQuranFoundationSource(
  hostedPage = import.meta.env.VITE_QURAN_COM_MUSHAF_HOSTED_URL,
  request: typeof fetch = globalThis.fetch,
): MushafSource {
  const localDirectory = () =>
    new URL(
      `${import.meta.env.BASE_URL}quran-com-mushaf/`,
      window.location.origin,
    )
  const numbered = hostedPage?.endsWith('/pages/1') ?? false
  const pageCount = numbered ? qcfV2PageCount : 1

  return {
    id: `foundation-1441h:${hostedPage || localDirectory().href}`,
    edition: 'foundation-1441h',
    pageCount,
    reuse: 'in-flight',
    async load(number, signal, reload) {
      mushafPageNumberSchema.parse(number)
      if (number > pageCount)
        throw new Error(
          'Quran Foundation page unavailable in this delivery mode',
        )

      const pageUrl = numbered
        ? new URL(String(number), hostedPage)
        : hostedPage || new URL('page-1.json', localDirectory())
      const fontUrl = hostedPage
        ? `${fontDirectory}/p${number}.woff2`
        : new URL('page-1.woff2', localDirectory())
      const [pageResponse, fontResponse] = await Promise.all([
        request(pageUrl, { signal, cache: 'no-store' }),
        request(fontUrl, { signal, cache: reload ? 'reload' : 'default' }),
      ])

      if (!pageResponse.ok || !fontResponse.ok)
        throw new Error('Missing Quran Foundation page assets')

      const payload: unknown = await pageResponse.json()
      const { lines, digest } = numbered
        ? parseEditionPage(payload, number)
        : {
            lines: openingLines(
              hostedPage
                ? parseRetainedPageOne(payload)
                : parsePageOne(payload),
            ),
            digest: pageOneFontDigest,
          }
      const font = await loadVerifiedFont(
        `QuranFoundationQcfPage${number}`,
        fontResponse,
        digest,
        signal,
      )
      return { number, lines, font }
    },
  }
}
