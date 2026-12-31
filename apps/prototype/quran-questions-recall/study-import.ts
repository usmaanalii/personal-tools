import { z } from 'zod'
import occurrenceInstructions from './occurrence-instructions.md?raw'
import {
  comparisonSchema,
  explanationSchema,
  occurrencesSchema,
  sequenceSchema,
  type Sequence,
  type Occurrences,
  type Explanation,
  type Comparison,
} from '../src/features/study/qaf-comparison'
import { getChapters } from '../src/features/quran/quran-api'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { getPassagePages } from '../src/features/study/study-mushaf-location'
import {
  confirmPassages,
  parseStudyPassage,
  type CapturedStudyPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import {
  answerLimit,
  citationLength,
  questionLimit,
  suppliedSourceSchema,
} from '@prototype/src/features/study/study-question-client'
import { normalizeStudySearch } from './study-search'

const importReferenceSchema = z.object({
  range: z
    .string()
    .trim()
    .max(citationLength)
    .refine(
      (range) => Boolean(parseStudyPassage(range)),
      'Use a valid range such as 20:118–119.',
    ),
  word: z.string().trim().max(citationLength).optional(),
  occurrence: wordReferenceSchema.optional(),
})

export const importEntrySchema = z.object({
  version: z.literal(1),
  question: z.string().trim().min(1).max(questionLimit),
  summary: z.string().trim().max(answerLimit),
  explanation: z.string().trim().max(answerLimit),
  quotation: z.string().max(answerLimit).default(''),
  memoryCue: z.string().max(answerLimit).default(''),
  references: z.array(importReferenceSchema),
  sources: z.array(suppliedSourceSchema),
  qafWorks: z.array(z.string().trim().min(1).max(citationLength)),
  blocks: z.array(z.unknown()).default([]),
})

export type ImportEntry = z.infer<typeof importEntrySchema>

export function parseCapture(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    !('version' in value) ||
    (value.version !== 1 && value.version !== 2)
  )
    throw new Error('version · Use version 1 or 2.')

  if ('conversations' in value)
    throw new Error('conversations · Use Import Qaf chats.')

  if (value.version === 2 && 'type' in value && value.type === 'explanation')
    return explanationSchema.safeParse(value)

  if (value.version === 2 && 'type' in value && value.type === 'occurrences')
    return occurrencesSchema.safeParse(value)

  if (value.version === 2 && 'type' in value && value.type === 'sequence')
    return sequenceSchema.safeParse(value)

  if (value.version === 2) return comparisonSchema.safeParse(value)

  if ('type' in value) throw new Error('type · Use version 2 for a comparison.')

  return importEntrySchema.safeParse(value)
}

export const captureSample = JSON.stringify(
  {
    version: 1,
    question: 'How do these openings differ?',
    summary: 'Recall each opening with the expression that follows.',
    explanation: 'Read the two openings side by side.',
    quotation: '',
    memoryCue: 'Say the first opening, then recall the next.',
    references: [],
    sources: [],
    qafWorks: [],
    blocks: [],
  } satisfies ImportEntry,
  null,
  2,
)

export const captureInstruction = `Prepare a single private Quran Questions & Recall entry as JSON.
1. Start similar-passage searches with Al-Isrāʾ through An-Nās (Surahs 17–114). Expand if asked or when the evidence points earlier.
2. Use Qaf MCP for every answer. List only the works actually consulted in qafWorks. If Qaf was unavailable or supplied no evidence, leave the list empty.
3. Prioritise memorisation. Give the main difference or sequence and a short recall cue before the full explanation.
4. When a comparison or difficult idea benefits from visuals, use colour, tables, diagrams, charts, labelled shapes or a described image. Keep the Arabic wording, labels and numbers readable as text.

${occurrenceInstructions}
For other answers use the version 1 sample below. Keep quotation, explanation and memoryCue separate. In sources use {"kind":"book","book":"…","author":"…","locator":"…"} or {"kind":"web","url":"https://…"}. The learner checks citations after capture.
In references use {"range":"20:118–119","word":"…"} with the exact Arabic word. Include "occurrence":"20:118:1" only when the exact word position is established.
List visual blocks in reading order. Use table (label, columns, rows), diagram (label, steps), shape (label, shape: circle, square or triangle), chart (label, points with label and value), image (label, reference URL if known, description), or text (text). Set kind to the block type and include a text fallback for unsupported content.

${captureSample}`

export async function getImportId(
  entry:
    | ImportEntry
    | Comparison
    | Explanation
    | Occurrences
    | Sequence
    | readonly ['Qaf', string, string],
) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(entry)),
  )
  const hex = Array.from(new Uint8Array(digest).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export type ImportPosition = {
  readonly reference: string
  readonly word?: string | undefined
} & (
  | {
      readonly matched: CapturedStudyPassage
      readonly passages: readonly StudyPassage[]
    }
  | { readonly message: string }
)

export async function getImportPositions(
  entry: ImportEntry,
  signal: AbortSignal,
  edition: Parameters<typeof createEditionSource>[0],
) {
  if (!entry.references.length) return []

  const source = createEditionSource(edition)
  const pages = new Map<number, ReturnType<typeof source.loadWords>>()
  const catalogue = getChapters(signal)

  return Promise.all(
    entry.references.map(
      async ({ range, word, occurrence }, index): Promise<ImportPosition> => {
        const input = { reference: range, word }
        const [passage] = await confirmPassages(range, signal, catalogue).catch(
          (error: unknown) => {
            signal.throwIfAborted()
            throw new Error(
              `references.${index}.range · ${error instanceof Error ? error.message : 'Could not validate the range.'}`,
            )
          },
        )
        const spelling = normalizeStudySearch(word ?? '')
        if (!spelling) return { ...input, message: 'Word missing · Unlinked' }
        if (!passage)
          return { ...input, message: 'Reference unavailable · Unlinked' }

        const { surah, start, end } = passage

        try {
          const pageNumbers = await getPassagePages(source, passage, signal)
          const matches = (
            await Promise.all(
              pageNumbers.map(async (page) => {
                const words =
                  pages.get(page) ?? source.loadWords(page, { signal })
                pages.set(page, words)

                return (await words).flatMap(({ ref, text }) => {
                  if (!ref) return []

                  const [chapter, aayah, position] = ref.split(':').map(Number)
                  if (
                    chapter !== surah ||
                    !aayah ||
                    !position ||
                    aayah < start ||
                    aayah > end ||
                    (occurrence && ref !== occurrence) ||
                    normalizeStudySearch(text) !== spelling
                  )
                    return []

                  return [{ page, aayah, position, text }]
                })
              }),
            )
          ).flat()
          const [match] = matches
          if (!match)
            return { ...input, message: 'Word unavailable · Unlinked' }
          if (matches.length > 1)
            return { ...input, message: 'More than one match · Unlinked' }

          const matched: CapturedStudyPassage = {
            surah,
            start: match.aayah,
            end: match.aayah,
            location: {
              edition: source.edition,
              page: match.page,
              occurrence: match.position,
            },
          }

          return {
            ...input,
            word: match.text,
            matched,
            passages: start === end ? [matched] : [passage, matched],
          }
        } catch {
          signal.throwIfAborted()
          return {
            ...input,
            message: 'Could not load position · Unlinked',
          }
        }
      },
    ),
  )
}
