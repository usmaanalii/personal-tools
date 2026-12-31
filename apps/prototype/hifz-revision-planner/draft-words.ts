import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import {
  getAayahReference,
  locateAayahPage,
} from '../src/features/study/study-mushaf-location'
import type { StudyQuestion } from '../src/features/study/study-question-client'
import type {
  SavedComparison,
  SavedExplanation,
} from '../src/features/study/qaf-comparison'
import { normalizePassageText } from '../src/features/study/study-search-text'
import type { BookPage } from './enrolment'
import type { CurrentMark } from './practice'

export type Edits = Pick<
  StudyQuestion,
  'question' | 'answer' | 'personal_note' | 'passages' | 'capture_details'
>

export type DraftChange = Pick<CurrentMark, 'ref'> & {
  readonly edits: Edits | null
}

const wordPattern = /[\p{L}\p{M}\p{N}\p{Cf}]+/gu

export function getResearchWords(research: SavedComparison | SavedExplanation) {
  if ('spans' in research) return research.spans

  return research.matches.flatMap(({ left, right }) =>
    [left, right].filter((word) => word !== null),
  )
}

export function getDraftAnswers(edits?: Edits | null) {
  const details = edits?.capture_details
  const research = details?.comparison ?? details?.explanation

  if (!research) return [edits?.answer ?? '']

  const words = getResearchWords(research).map((word) => word.text)

  if (edits?.answer === research.entry.answer) return words

  return [...words, edits?.answer ?? '']
}

function getSpelling(word: string) {
  return normalizePassageText(word.replace(/[ۥۦ\p{Cf}]/gu, ''))
}

export function getTerms(answers: readonly string[]) {
  return new Set(
    answers
      .flatMap((text) => text.match(wordPattern) ?? [])
      .map(getSpelling)
      .filter(Boolean),
  )
}

export function coverWords(text: string, terms: ReadonlySet<string>) {
  return text.replace(wordPattern, (word) =>
    terms.has(getSpelling(word)) ? '［…］' : word,
  )
}

export function exposesAnswer(text: string, terms: ReadonlySet<string>) {
  return (
    text.match(wordPattern)?.some((word) => terms.has(getSpelling(word))) ??
    false
  )
}

export function useDraftWords(page: BookPage, marks: readonly CurrentMark[]) {
  const client = useAccountQueryClient()
  const source = createEditionSource(page.edition)
  const refs = marks.map(({ ref }) => ref)

  return useQuery(
    {
      queryKey: ['draft-words', source.id, page.page, refs],
      staleTime: Infinity,
      queryFn: async ({ signal }) => {
        const pages = await Promise.all(
          refs.map((ref) =>
            page.edition === 'foundation-1441h'
              ? locateAayahPage(
                  source,
                  page.page,
                  getAayahReference(ref),
                  signal,
                  ref,
                )
              : getQulPassagePage(ref, page.edition),
          ),
        )
        const sheets = await Promise.all(
          [...new Set(pages)].map(async (number) => ({
            number,
            words: await source.loadWords(number, { signal }),
          })),
        )

        return refs.map((ref, index) => {
          const sheet = sheets.find((item) => item.number === pages[index])
          const word = sheet?.words.find((token) => token.ref === ref)

          if (!sheet || !word?.text.trim())
            throw new Error('Missing marked word')

          return { ref, number: sheet.number, text: word.text }
        })
      },
    },
    client,
  )
}
