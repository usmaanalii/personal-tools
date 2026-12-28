import { acquirePage } from '@prototype/src/features/mushaf/mushaf-resources'
import type { MushafSource } from '@prototype/src/features/mushaf/mushaf-source'
import type { SavedComparison } from '@prototype/src/features/study/qaf-comparison'
import {
  getAayahReference,
  getReferencedWords,
  getStudyPassageWord,
} from '@prototype/src/features/study/study-mushaf-location'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { getExcerptSpans, matchExcerpt } from '../verify-comparison'

export async function getRecallTargets(
  { entry, matches }: SavedComparison,
  passages: StudyQuestion['passages'],
  source: MushafSource,
) {
  async function verifySide(side: 'left' | 'right') {
    const reference = entry.data[side]
    const passage = passages?.find(
      ({ surah, start }) => `${surah}:${start}` === reference,
    )
    const first = matches.find((pair) => pair[side])?.[side]

    if (
      !first ||
      passage?.location?.edition !== source.edition ||
      passage.location.page !== first.page ||
      getStudyPassageWord(passage) !== first.start ||
      matches.length !== entry.data.differences.length
    )
      throw new Error('Unresolved passage')

    const lease = acquirePage(first.page, source, false)

    try {
      const page = await lease.ready

      if (!page) throw new Error('Missing page')

      const words = getReferencedWords(page)
        .filter(({ ref }) => getAayahReference(ref) === reference)
        .map((word) => ({ ...word, page: page.number }))

      const matched = entry.data.differences.flatMap((pair, index) => {
        const other = side === 'left' ? pair.right : pair.left
        const actual = matchExcerpt(
          { passage, words },
          pair[side],
          other,
          reference,
        )
        const saved = matches[index]?.[side]

        if (
          actual?.text !== saved?.text ||
          actual?.start !== saved?.start ||
          actual?.end !== saved?.end ||
          actual?.page !== saved?.page
        )
          throw new Error('Disputed excerpt')

        if (!actual) return []

        const start = words.findIndex(({ ref }) => ref === actual.start)
        const end = words.findIndex(({ ref }) => ref === actual.end)

        return words.slice(start, end + 1).map(({ ref }) => ref)
      })

      const answer = getExcerptSpans(words, entry.recall.reveal).flat()

      return [...matched, ...answer.map(({ ref }) => ref)]
    } finally {
      lease.release()
    }
  }

  const targets = await Promise.all([verifySide('left'), verifySide('right')])

  return targets.flat()
}
