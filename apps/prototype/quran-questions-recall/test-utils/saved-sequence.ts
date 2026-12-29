import { savedSequenceSchema } from '../../src/features/study/qaf-comparison'
import type { StudyQuestion } from '../../src/features/study/study-question-client'
import sample from './sequence.json'

export function buildSequenceExample(entry = sample) {
  return {
    question: entry.question,
    answer: entry.answer,
    capture_details: {
      summary: '',
      qaf_works: [],
      sequence: savedSequenceSchema.parse({
        original: JSON.stringify(entry),
        entry,
      }),
    },
  } satisfies Partial<StudyQuestion>
}
