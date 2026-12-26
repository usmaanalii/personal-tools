import { waitForSource } from './wait-for-source.ts'
import type { VerseWordField } from '../../../packages/api-contracts/src/quran-word-details.ts'
import {
  isSequentialVersePagination,
  VERSES_PER_PAGE,
  type VersesResponse,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import type { ReaderContent } from './reader-content.ts'
import { enrichGrammar, type MorphologyReader } from './morphology.ts'
import {
  type DictionarySource,
  enrichDictionaryAvailability,
} from './word-availability.ts'

type Config = {
  readRequiredPage: NonNullable<ReaderContent['readVersePage']>
  readMorphology?: MorphologyReader
  lane?: DictionarySource
  mufradat?: DictionarySource
  timeoutMs: number
}

function getVerifiedPage(
  result: VersesResponse,
  chapter: number,
  page: number,
) {
  if (!isSequentialVersePagination(page, result.nextPage))
    throw new Error('Unexpected verse pagination')

  const verses = result.verses.map((verse) => {
    if (Math.ceil(verse.number / VERSES_PER_PAGE) !== page)
      throw new Error('Verse identity mismatch')

    const { words, ...text } = verse

    if (
      words?.some(
        (word) => word.chapter !== chapter || word.verse !== verse.number,
      )
    )
      return text

    return verse
  })

  return { ...result, verses }
}

export function createVerseReader({
  readRequiredPage,
  readMorphology,
  lane,
  mufradat,
  timeoutMs,
}: Config) {
  return async (
    chapter: number,
    page: number,
    requestSignal: AbortSignal,
    requestedWordFields: readonly VerseWordField[] = [],
  ) => {
    const deadline = new AbortController()
    const signal = AbortSignal.any([requestSignal, deadline.signal])
    const timer = setTimeout(() => deadline.abort(), timeoutMs)

    try {
      const wants = (selector: VerseWordField) =>
        requestedWordFields.includes(selector)
      const source = await waitForSource(
        readRequiredPage(chapter, page, signal, requestedWordFields.length > 0),
        signal,
      )

      signal.throwIfAborted()

      const result = getVerifiedPage(source, chapter, page)

      if (!wants('grammar') && !wants('lane') && !wants('mufradat'))
        return result

      const withGrammar = await enrichGrammar(
        result,
        chapter,
        signal,
        readMorphology,
      )
      const content =
        !wants('lane') && !wants('mufradat')
          ? withGrammar
          : await enrichDictionaryAvailability(
              withGrammar,
              signal,
              wants('lane') ? lane : undefined,
              wants('mufradat') ? mufradat : undefined,
            )
      requestSignal.throwIfAborted()
      if (wants('grammar')) return content
      return {
        ...content,
        verses: content.verses.map((verse) => ({
          ...verse,
          ...(verse.words && {
            words: verse.words.map(({ grammar: _grammar, ...word }) => word),
          }),
        })),
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
