import {
  comparisonSchema,
  savedExplanationSchema,
  type SavedComparison,
} from '../../src/features/study/qaf-comparison'
import sample from './comparison.json'
import example from './explanation.json'
import type { StudyQuestion } from '../../src/features/study/study-question-client'

export const comparison: SavedComparison = {
  entry: comparisonSchema.parse(sample),
  original: JSON.stringify(sample, null, 2),
  matches: [
    {
      left: {
        text: 'وَٱدۡخُلُواْ ٱلۡبَابَ سُجَّدٗا',
        start: '2:58:11',
        end: '2:58:13',
        page: 9,
      },
      right: {
        text: 'وَقُولُواْ حِطَّةٞ وَٱدۡخُلُواْ',
        start: '7:161:11',
        end: '7:161:13',
        page: 171,
      },
    },
    {
      left: { text: 'رَغَدٗا', start: '2:58:10', end: '2:58:10', page: 9 },
      right: null,
    },
  ],
}

export function buildReadingExample(details = comparison.entry.details) {
  return {
    question: 'ما الذي يأتي أولاً بعد شِئۡتُمۡ؟',
    answer: comparison.entry.answer,
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { edition: 'qul-1405h', page: 9, occurrence: 11 },
      },
      {
        surah: 7,
        start: 161,
        end: 161,
        location: { edition: 'qul-1405h', page: 171, occurrence: 11 },
      },
    ],
    capture_details: {
      comparison: { ...comparison, entry: { ...comparison.entry, details } },
      summary: '',
      qaf_works: [],
    },
  } satisfies Partial<StudyQuestion>
}

export function buildExplanationExample() {
  return {
    question: example.question,
    answer: example.answer,
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { edition: 'qul-1405h', page: 9, occurrence: 6 },
      },
    ],
    capture_details: {
      summary: '',
      qaf_works: [],
      explanation: savedExplanationSchema.parse({
        entry: example,
        original: JSON.stringify(example),
        spans: [{ text: 'فَكُلُواْ', start: '2:58:6', end: '2:58:6', page: 9 }],
      }),
    },
  } satisfies Partial<StudyQuestion>
}
