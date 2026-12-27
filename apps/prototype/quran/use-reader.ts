import { getReaderErrorMessage } from '@prototype/src/features/quran/reader-error'
import { useEffect, useState } from 'react'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  getVerses,
  getWordGrammar,
  type Chapter,
  type VersePage,
} from '../src/features/quran/quran-api'
import { getVersePage } from './reading-location'

export type RetryGrammar = (
  word: QuranWord,
  signal: AbortSignal,
) => Promise<'recovered' | 'failed'>

function sameOccurrence(word: QuranWord, candidate: QuranWord) {
  return occurrenceKey(candidate) === occurrenceKey(word)
}

function getRecoveredAvailability(
  word: QuranWord,
  grammar: QuranWord['grammar'],
): QuranWord['availability'] {
  if (!word.availability) return undefined

  if (grammar?.status !== 'available')
    return { ...word.availability, corpus: 'missing' }

  const corpus = dictionaryLookups(grammar).length ? 'lexical' : 'grammar_only'

  return { ...word.availability, corpus }
}

type ReadingPosition = {
  readonly chapter: number
  readonly page: number
  readonly attempt: number
}
type VersesState = ReadingPosition &
  (
    | { readonly status: 'loading' }
    | { readonly status: 'error'; readonly message: string }
    | { readonly status: 'ready'; readonly data: VersePage }
  )

/** Reading rules and requests stay independent from the reader's screen composition. */
export function useReader(chapters: readonly [Chapter, ...Chapter[]]) {
  const [current, setCurrent] = useState<VersesState>({
    chapter: chapters[0].id,
    page: 1,
    attempt: 0,
    status: 'loading',
  })
  const { chapter: selected, page, attempt } = current
  const [activeVerse, setActiveVerse] = useState<number | null>(null)
  const key = `${selected}:${page}:${attempt}`
  useEffect(() => {
    if (current.status !== 'loading') return
    const controller = new AbortController()
    getVerses(current.chapter, current.page, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setCurrent((state) =>
            state === current ? { ...current, status: 'ready', data } : state,
          )
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setCurrent((state) =>
            state === current
              ? {
                  ...current,
                  status: 'error',
                  message: getReaderErrorMessage(error),
                }
              : state,
          )
      })
    return () => controller.abort()
  }, [current])

  const chapterIndex = chapters.findIndex((item) => item.id === selected)
  const chapter = chapters[chapterIndex] ?? chapters[0]
  const goToPage = (chapter: number, page: number) => {
    setCurrent((state) =>
      state.chapter === chapter && state.page === page
        ? state
        : { chapter, page, attempt: state.attempt, status: 'loading' },
    )
  }
  const openChapter = (id: number, verse = 1) => {
    goToPage(id, getVersePage(verse))
    setActiveVerse(null)
  }
  const retryGrammar: RetryGrammar = async (word, signal) => {
    const grammar = await getWordGrammar(word, signal, word.arabic)

    signal.throwIfAborted()

    if (grammar.status === 'temporarily_unavailable') return 'failed'

    setCurrent((state) => {
      if (
        state.chapter !== selected ||
        state.page !== page ||
        state.attempt !== attempt ||
        state.status !== 'ready'
      )
        return state
      return {
        ...state,
        data: {
          ...state.data,
          verses: state.data.verses.map((verse) => {
            if (verse.number !== word.verse || !verse.words) return verse
            return {
              ...verse,
              words: verse.words.map((item) =>
                sameOccurrence(word, item)
                  ? {
                      ...item,
                      grammar,
                      availability: getRecoveredAvailability(item, grammar),
                    }
                  : item,
              ),
            }
          }),
        },
      }
    })
    return 'recovered'
  }

  return {
    reading: {
      selected,
      chapter,
      page,
      current,
      key,
      activeVerse,
      verses: current.status === 'ready' ? current.data.verses : [],
      previousChapter: chapters[chapterIndex - 1],
      nextChapter: chapters[chapterIndex + 1],
    },
    actions: {
      retryGrammar,
      commitWordPage: (page: number, data: VersePage) => {
        setCurrent({ chapter: selected, page, attempt, status: 'ready', data })
        setActiveVerse(null)
      },
      openChapter,
      openSavedVerse: (chapterId: number, verseNumber: number) => {
        openChapter(chapterId, verseNumber)
        setActiveVerse(verseNumber)
      },
      activateVerse: (verseNumber: number) => setActiveVerse(verseNumber),
      previousPage: () => goToPage(selected, page - 1),
      nextPage: () => {
        if (current.status === 'ready' && current.data.nextPage !== null)
          goToPage(selected, current.data.nextPage)
      },
      retryVerses: () =>
        setCurrent({
          chapter: selected,
          page,
          attempt: attempt + 1,
          status: 'loading',
        }),
    },
  }
}
