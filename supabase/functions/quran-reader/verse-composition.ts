import { waitForSource } from './wait-for-source.ts'
import type { VerseWordField } from '../../../packages/api-contracts/src/quran-word-details.ts'
import type { VersesResponse } from '../../../packages/api-contracts/src/quran-reading.ts'
import { enrichGrammar, type MorphologyReader } from './morphology.ts'
import {
  type DictionarySource,
  enrichDictionaryAvailability,
} from './word-availability.ts'

type Config = {
  readRequiredPage: (
    chapter: number,
    page: number,
    signal: AbortSignal,
  ) => Promise<VersesResponse>
  readMorphology?: MorphologyReader
  lane?: DictionarySource
  mufradat?: DictionarySource
  timeoutMs: number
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
    requestedWordFields?: readonly VerseWordField[],
  ) => {
    const deadline = new AbortController()
    const signal = AbortSignal.any([requestSignal, deadline.signal])
    const timer = setTimeout(() => deadline.abort(), timeoutMs)

    try {
      const wants = (selector: VerseWordField) =>
        !requestedWordFields || requestedWordFields.includes(selector)
      const verses = await waitForSource(
        readRequiredPage(chapter, page, signal),
        signal,
      )
      signal.throwIfAborted()
      if (!wants('grammar') && !wants('lane') && !wants('mufradat'))
        return verses

      const withGrammar = await enrichGrammar(
        verses,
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
