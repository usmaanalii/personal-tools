import type { useWordMeaning } from '@prototype/src/features/qul/use-word-meaning'
import type { useWordNavigation } from '../use-word-navigation'
import {
  MushafPage,
  type MushafPageProps,
} from '@prototype/src/features/mushaf/mushaf-page'

export type WordSource = {
  readonly page: number
  readonly getPageWords: ReturnType<typeof useWordNavigation>['getPageWords']
  readonly loadMeanings: ReturnType<typeof useWordMeaning>['loadMeanings']
}

export async function loadPracticeWords({
  page,
  getPageWords,
  loadMeanings,
}: WordSource) {
  const [tokens, meanings] = await Promise.all([
    getPageWords(page),
    loadMeanings(),
  ])

  if (!tokens.length) throw new Error('Page unavailable')

  return tokens.flatMap(({ ref, text }) => {
    if (!ref) return []

    return [{ ref, text, meaning: meanings[ref]?.trim() }]
  })
}

export type Word = Awaited<ReturnType<typeof loadPracticeWords>>[number]

export function PracticePassage({
  page,
  source,
  word,
}: {
  readonly page: number
  readonly source: MushafPageProps['source']
  readonly word: Word
}) {
  return (
    <section
      aria-label={`Mushaf page ${page}`}
      className="grid justify-items-center [--mushaf-available-height:max(21rem,calc(100dvh-23rem))]"
    >
      <MushafPage number={page} source={source} highlightedWords={[word.ref]} />
    </section>
  )
}
