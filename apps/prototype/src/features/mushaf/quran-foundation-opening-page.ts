import { z } from 'zod'
import { pageOneSchema } from '@scratch-pages/api-contracts/quran-com-mushaf'

import { readableArabic } from './mushaf-source'

const pageWord = z.object({
  page_number: z.literal(1),
  line_number: z.number().int().min(2).max(8),
  position: z.number().int().positive(),
  char_type_name: z.enum(['word', 'end']),
  code_v2: z.string().min(1),
  text_qpc_hafs: z.string().min(1),
})

const pageOne = z.object({
  pagination: z.object({ next_page: z.null() }),
  verses: z
    .array(
      z.object({
        verse_key: z.string(),
        words: z.array(pageWord),
      }),
    )
    .length(7),
})

const wordCounts = [4, 4, 2, 3, 4, 3, 9]
const lineTokenCounts = [5, 5, 7, 6, 6, 4, 3]
const firstOpeningGlyph = 0xfc41
const openingPositions = wordCounts.flatMap((words, index) => {
  const verse = index + 1

  return Array.from({ length: words + 1 }, (_, token) => ({
    verse,
    ref: token < words ? `1:${verse}:${token + 1}` : null,
  }))
})
type Token = {
  readonly position: string
  readonly ref: string | null
  readonly glyph: string
  readonly text: string
}

export function parseRetainedPageOne(response: unknown) {
  const { lines } = pageOneSchema.parse(response)

  if (
    lines.length !== lineTokenCounts.length ||
    !lines.every(
      ({ number, tokens }, index) =>
        number === index + 2 && tokens.length === lineTokenCounts[index],
    )
  ) {
    throw new Error('Unexpected line layout on hosted Mushaf page 1')
  }

  return lines.map(({ number, tokens }, lineIndex) => {
    const offset = lineTokenCounts
      .slice(0, lineIndex)
      .reduce((sum, count) => sum + count, 0)
    const mappedTokens = tokens.map((token, tokenIndex): Token => {
      const index = offset + tokenIndex
      const glyph = String.fromCodePoint(firstOpeningGlyph + index)
      const position = openingPositions[index]

      if (!position || token.glyph !== glyph) {
        throw new Error('Unexpected glyph on hosted Mushaf page 1')
      }

      if (token.kind === 'word' && token.reference !== position.ref) {
        throw new Error('Unexpected word reference on hosted Mushaf page 1')
      }

      if (token.kind === 'word' && !readableArabic.test(token.arabic)) {
        throw new Error('Missing readable Arabic on hosted Mushaf page 1')
      }

      if (token.kind === 'word') {
        return {
          position: token.reference,
          ref: token.reference,
          glyph: token.glyph,
          text: token.arabic,
        }
      }

      if (position.ref !== null || token.verseNumber !== position.verse) {
        throw new Error('Unexpected verse end on hosted Mushaf page 1')
      }

      return {
        position: `1:${token.verseNumber}:end`,
        ref: null,
        glyph: token.glyph,
        text: String(token.verseNumber),
      }
    })

    return { number, tokens: mappedTokens }
  })
}

export function parsePageOne(response: unknown) {
  const { verses } = pageOne.parse(response)
  let previousLine = 2
  // Page 1's verified WOFF2 assigns consecutive glyphs to the 36 positioned records.
  let glyphCodePoint = firstOpeningGlyph
  const lines = new Map<number, Token[]>()

  for (const [verseIndex, verse] of verses.entries()) {
    const verseNumber = verseIndex + 1
    const wordCount = wordCounts[verseIndex]
    const verseKey = `1:${verseNumber}`

    if (
      wordCount === undefined ||
      verse.verse_key !== verseKey ||
      verse.words.length !== wordCount + 1
    ) {
      throw new Error('Incomplete or unexpected verse on Mushaf page 1')
    }

    for (const [index, word] of verse.words.entries()) {
      const marker = index === wordCount
      const expectedType = marker ? 'end' : 'word'
      const position = `${verseKey}:${index + 1}`

      if (
        word.position !== index + 1 ||
        word.char_type_name !== expectedType ||
        word.line_number < previousLine ||
        word.code_v2 !== String.fromCodePoint(glyphCodePoint) ||
        (!marker && !readableArabic.test(word.text_qpc_hafs))
      ) {
        throw new Error('Unexpected word or verse end on Mushaf page 1')
      }

      const token = {
        position,
        ref: marker ? null : position,
        glyph: word.code_v2,
        text: word.text_qpc_hafs,
      }
      const line = lines.get(word.line_number)

      if (line) line.push(token)
      else lines.set(word.line_number, [token])

      previousLine = word.line_number
      glyphCodePoint += 1
    }
  }

  const matchesLayout = lineTokenCounts.every(
    (count, index) => lines.get(index + 2)?.length === count,
  )

  if (!matchesLayout) throw new Error('Unexpected line layout on Mushaf page 1')

  return Array.from(lines, ([number, tokens]) => ({ number, tokens }))
}
