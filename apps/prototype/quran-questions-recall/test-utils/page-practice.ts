import { savedExplanationSchema } from '../../src/features/study/qaf-comparison'
import {
  buildExplanationExample,
  buildReadingExample,
} from './saved-comparison'

function buildPageExplanation(aayah: number, text: string, prompt: string) {
  const example = buildExplanationExample()
  const { entry } = example.capture_details.explanation
  const ref = `2:${aayah}`
  const start = `${ref}:4`
  const saved = {
    ...entry,
    question: prompt,
    answer: text,
    recall: { prompt, reveal: text },
    data: { ...entry.data, ref, phrase: text },
    details: [{ title: 'Wording', text, sourceNumbers: [1] }],
  }

  return {
    question: prompt,
    answer: text,
    passages: [
      {
        surah: 2,
        start: aayah,
        end: aayah,
        location: { edition: 'qul-1405h', page: 9, occurrence: 4 },
      },
    ],
    capture_details: {
      summary: '',
      qaf_works: [],
      explanation: savedExplanationSchema.parse({
        entry: saved,
        original: JSON.stringify(saved),
        spans: [{ text, start, end: start, page: 9 }],
      }),
    },
  } satisfies ReturnType<typeof buildExplanationExample>
}

export function buildPageExamples() {
  return [
    buildPageExplanation(60, 'لِقَوۡمِهِۦ', 'For whom did Musa seek water?'),
    buildReadingExample(),
    buildExplanationExample(),
    buildPageExplanation(59, 'قَوۡلًا', 'What did they change?'),
  ]
}
