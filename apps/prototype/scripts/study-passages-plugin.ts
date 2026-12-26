import type { Plugin } from 'vite'
import { normalizePassageText } from '../src/features/study/study-search-text'
import { readMushaf } from './vocabulary/mushaf-alignment'

const moduleId = 'virtual:study-passages'
const resolvedId = `\0${moduleId}`

export const studyPassagesPlugin = {
  name: 'study-passage-text',
  resolveId(id) {
    return id === moduleId ? resolvedId : null
  },
  async load(id) {
    if (id !== resolvedId) return

    const { words, wordCountsByVerse } = await readMushaf()
    const passages = Array.from(wordCountsByVerse, ([ref, count]) => {
      const text = Array.from({ length: count }, (_, index) =>
        words.get(`${ref}:${index + 1}`),
      ).join(' ')

      return [ref, normalizePassageText(text)]
    })

    return `export default ${JSON.stringify(passages)}`
  },
} satisfies Plugin
