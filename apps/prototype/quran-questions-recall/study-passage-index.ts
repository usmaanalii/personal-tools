import passages from 'virtual:study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'

export const passageIndex = passages.map(([reference, arabic]) => ({
  reference,
  arabic,
  normalized: normalizePassageText(arabic),
}))
