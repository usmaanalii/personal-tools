import { savedOccurrencesSchema } from '../../src/features/study/qaf-comparison'
import type { StudyQuestion } from '../../src/features/study/study-question-client'
import entry from './occurrences.json'

export function buildOccurrencesExample() {
  const positions = [
    { aayah: 61, occurrence: 9, before: 'إِبۡلِيسَ', after: 'ءَأَسۡجُدُ' },
    { aayah: 62, occurrence: 1, before: '', after: 'أَرَءَيۡتَكَ' },
    { aayah: 63, occurrence: 1, before: '', after: 'ٱذۡهَبۡ' },
  ]
  const hits = positions.map(({ aayah, occurrence, before, after }) => {
    const start = `17:${aayah}:${occurrence}`

    return {
      start,
      end: start,
      before,
      after,
      text: entry.data.query,
      page: 288,
    }
  })

  return {
    question: entry.question,
    answer: entry.answer,
    passages: positions.map(({ aayah, occurrence }) => ({
      surah: 17,
      start: aayah,
      end: aayah,
      location: { edition: 'qul-1405h', page: 288, occurrence },
    })),
    capture_details: {
      summary: '',
      qaf_works: [],
      occurrences: savedOccurrencesSchema.parse({
        entry,
        original: JSON.stringify(entry),
        hits,
      }),
    },
  } satisfies Partial<StudyQuestion>
}
