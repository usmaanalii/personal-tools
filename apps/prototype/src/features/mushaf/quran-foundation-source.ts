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
import { normalizePassageText } from '../study/study-search-text'
import { surahNames } from './surah-names'

const pageOneFontDigest = 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo='
const fontDirectory =
  'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'
const centeredFinalPageLines = [4, 9, 14, 15]

function openingLines(
  lines: ReturnType<typeof parseRetainedPageOne>,
): MushafLine[] {
  return [
    {
      type: 'surah_name',
      surah: 1,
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
    throw new Error('Unexpected Quran Foundation page', {
      cause: 'wrong-identity',
    })

  if (number === 1)
    return {
      lines: openingLines(parseRetainedPageOne(page)),
      digest: page.fontSha256,
    }

  const seenWords = new Set<string>()
  const verses = page.lines.map((line): MushafLine => {
    if (line.tokens.length === 0)
      throw new Error('Missing Quran Foundation line tokens', {
        cause: 'malformed-asset',
      })

    return {
      type: 'ayah',
      number: line.number,
      centered:
        number <= 2 ||
        line.tokens.length === 1 ||
        (number === qcfV2PageCount &&
          centeredFinalPageLines.includes(line.number)),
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
          throw new Error('Invalid Quran Foundation word mapping', {
            cause: 'malformed-asset',
          })
        }
        seenWords.add(ref)
        return { ref, glyph: token.glyph, text: token.arabic }
      }),
    }
  })

  const decorations = (page.decorations ?? []).map((line): MushafLine => {
    if (line.kind !== 'heading')
      return { type: 'basmallah', number: line.number, centered: true }

    if (!readableArabic.test(line.arabic))
      throw new Error('Missing readable Quran Foundation heading', {
        cause: 'malformed-asset',
      })

    const name = normalizePassageText(line.arabic)
    const index = surahNames.findIndex(
      (title) => normalizePassageText(title) === name,
    )

    return {
      type: 'surah_name',
      ...(index >= 0 && { surah: index + 1 }),
      number: line.number,
      centered: true,
      text: `سُورَةُ ${line.arabic}`,
    }
  })

  const lines = [...verses, ...decorations].sort((a, b) => a.number - b.number)
  const lineLimit = number === 2 ? 8 : 15
  if (
    seenWords.size === 0 ||
    lines.some(
      (line, index) =>
        line.number > lineLimit || lines[index - 1]?.number === line.number,
    )
  ) {
    throw new Error('Invalid Quran Foundation line layout', {
      cause: 'malformed-asset',
    })
  }

  return { lines, digest: page.fontSha256 }
}

export function createQuranFoundationSource(
  hostedUrl = import.meta.env.VITE_MUSHAF_READER_HOSTED_URL,
  request: typeof fetch = globalThis.fetch,
): MushafSource & {
  loadLines: (
    number: number,
    signal: AbortSignal,
  ) => Promise<readonly MushafLine[]>
  loadWords: (
    number: number,
    options: { signal: AbortSignal },
  ) => Promise<readonly MushafToken[]>
} {
  const localDirectory = () =>
    new URL(`${import.meta.env.BASE_URL}mushaf-reader/`, window.location.origin)
  const pageCount = hostedUrl ? qcfV2PageCount : 1

  async function loadData(number: number, signal: AbortSignal) {
    mushafPageNumberSchema.parse(number)
    if (number > pageCount)
      throw new Error('Quran Foundation page unavailable in this delivery mode')

    const relativePagePath = number === 1 ? '' : String(number)
    const pageUrl = hostedUrl
      ? new URL(relativePagePath, hostedUrl)
      : new URL('page-1.json', localDirectory())
    const pageResponse = await request(pageUrl, { signal, cache: 'no-store' })
    if (!pageResponse.ok)
      throw new Error('Missing Quran Foundation page assets', {
        cause: 'missing-asset',
      })

    const payload: unknown = await pageResponse.json()

    return hostedUrl
      ? parseEditionPage(payload, number)
      : {
          lines: openingLines(parsePageOne(payload)),
          digest: pageOneFontDigest,
        }
  }

  return {
    id: `foundation-1441h:${hostedUrl || localDirectory().href}`,
    edition: 'foundation-1441h',
    pageCount,
    reuse: 'in-flight',
    async loadLines(number, signal) {
      return (await loadData(number, signal)).lines
    },
    async loadWords(number, { signal }) {
      const { lines } = await loadData(number, signal)

      return lines.flatMap((line) =>
        line.type === 'ayah'
          ? line.tokens.filter((token) => token.ref !== null)
          : [],
      )
    },
    async load(number, signal, reload) {
      mushafPageNumberSchema.parse(number)
      if (number > pageCount)
        throw new Error(
          'Quran Foundation page unavailable in this delivery mode',
        )

      const fontUrl = hostedUrl
        ? `${fontDirectory}/p${number}.woff2`
        : new URL('page-1.woff2', localDirectory())
      const [{ lines, digest }, fontResponse] = await Promise.all([
        loadData(number, signal),
        request(fontUrl, { signal, cache: reload ? 'reload' : 'default' }),
      ])

      if (!fontResponse.ok)
        throw new Error('Missing Quran Foundation page assets')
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
