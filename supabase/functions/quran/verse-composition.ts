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
  return async (chapter: number, page: number, requestSignal: AbortSignal) => {
    const deadline = new AbortController()
    const signal = AbortSignal.any([requestSignal, deadline.signal])
    const timer = setTimeout(() => deadline.abort(), timeoutMs)

    try {
      const verses = await readRequiredPage(chapter, page, signal)
      signal.throwIfAborted()

      const withGrammar = await enrichGrammar(
        verses,
        chapter,
        signal,
        readMorphology,
      )
      const content = await enrichDictionaryAvailability(
        withGrammar,
        signal,
        lane,
        mufradat,
      )
      requestSignal.throwIfAborted()

      return content
    } finally {
      clearTimeout(timer)
    }
  }
}
