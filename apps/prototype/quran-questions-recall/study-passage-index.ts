import passages from 'virtual:study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'
import {
  formatPassage,
  parseStudyPassage,
} from '@prototype/src/features/study/study-passages'

export const passageIndex = passages.map(([reference, arabic]) => ({
  reference,
  arabic,
  normalized: normalizePassageText(arabic),
}))

export function getSuggestions(query: string) {
  const phrase = normalizePassageText(query === 'ضيزا' ? 'ضيزى' : query)

  return passageIndex.flatMap(({ reference, normalized, arabic }) => {
    if (!normalized.includes(phrase)) return []

    const passage = parseStudyPassage(reference)
    if (!passage) throw new Error('Invalid passage reference')

    return [{ passage, arabic, normalized, phrase }]
  })
}

export function getWordMatches(query: string, origin: string) {
  return getSuggestions(query).flatMap(
    ({ passage, normalized, phrase, arabic }) => {
      const reference = formatPassage(passage)

      if (reference === origin) return []

      const words = arabic.split(' ')
      const terms = phrase.split(' ')
      const tokens = normalized.split(' ')
      const positions = tokens.flatMap((_, index) =>
        terms.every((term, i) => term === tokens[index + i]) ? [index] : [],
      )

      return positions.map((offset) => ({
        passage,
        words,
        offset,
        end: offset + terms.length,
        label:
          positions.length > 1
            ? `${reference} · Word ${offset + 1}`
            : reference,
      }))
    },
  )
}
