import { z } from 'zod'
import { prepareLayoutBlocks } from '@prototype/src/features/study/qaf-layout'
import { getImportId } from './study-import'
import type { createEditionSource } from '../src/features/mushaf/edition-source'
import { editionSchema } from '../src/features/mushaf/mushaf-source'
import {
  getAayahReference,
  getPassagePages,
} from '@prototype/src/features/study/study-mushaf-location'
import {
  parseStudyPassage,
  formatPassage,
} from '@prototype/src/features/study/study-passages'
import { citationUrlSchema } from '@prototype/src/features/study/study-source-url'
import {
  answerLimit,
  citationLength,
  questionLimit,
  questionSchema,
} from '@prototype/src/features/study/study-question-client'
import {
  attachedImageSchema,
  type VisualBlock,
} from '@prototype/src/features/study/study-visual-blocks'

const identifier = z.string().trim().min(1).max(questionLimit)
const conversationSchema = z.object({
  id: identifier,
  title: identifier,
  edition: editionSchema.optional(),
  turns: z.unknown().array().min(1),
})
export const historySchema = z
  .object({
    version: z.literal([1, 2]),
    project: z.literal('Qaf'),
    conversations: conversationSchema
      .array()
      .min(1)
      .refine(
        (rows) => new Set(rows.map((row) => row.id)).size === rows.length,
      ),
  })
  .transform(({ version, conversations }) => ({
    conversations: conversations.map((chat) => ({ ...chat, version })),
  }))
export type Conversation = z.infer<
  typeof historySchema
>['conversations'][number]
const turnSchema = z.object({
  id: identifier,
  question: z.string().trim().min(1).max(answerLimit),
  answer: z.string().max(answerLimit),
  blocks: z.unknown().array().optional(),
  references: z.string().array(),
  kind: z.enum(['Question', 'Follow-up', 'Correction', 'Review']),
  parentId: identifier.optional(),
  images: attachedImageSchema.array().default([]),
})

function getCells(line: string) {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim())
}

function getVisuals(answer: string) {
  return Array.from(
    answer.matchAll(
      /^\|.*\|[ \t]*\r?\n\|[ :|-]+\|[ \t]*(?:\r?\n\|.*\|[ \t]*)+|image_group([^]*)/gmu,
    ),
  ).flatMap<VisualBlock>(([raw, image]) => {
    if (image !== undefined) {
      const description = z
        .object({ query: z.string().array().min(1) })
        .safeParse(JSON.parse(image))

      if (!description.success) throw new Error('Unreadable image group')

      return [
        {
          kind: 'image',
          label: 'Image unavailable',
          description: description.data.query.join(' · '),
        },
      ]
    }

    const [header = '', , ...lines] = raw.split(/\r?\n/u)
    const columns = getCells(header)
    const rows = lines.map(getCells)

    if (
      columns.some((column) => !column) ||
      rows.some((row) => row.length !== columns.length)
    )
      throw new Error('Unreadable table')

    return [{ kind: 'table', label: 'Comparison', columns, rows }]
  })
}

function getAnswer({ answer, images }: z.infer<typeof turnSchema>) {
  const citations = Array.from(
    answer.matchAll(/url([^]+)([^]+)/gu),
    ([, label, url]) => ({ label, url: citationUrlSchema.parse(url) }),
  )
  const urls = [...new Set(citations.map(({ url }) => url))]
  const works = citations.flatMap(({ label, url }) =>
    label &&
    label.length <= citationLength &&
    url.startsWith('https://qaf.ai/ar/passages/')
      ? [label]
      : [],
  )
  const labelled = answer.replace(
    /url([^]+)([^]+)/gu,
    (_, label: string, url: string) =>
      `${label} [${urls.indexOf(citationUrlSchema.parse(url)) + 1}]`,
  )
  const text = labelled.replace(/image_group[^]*/gu, '[Image unavailable]')

  if (text.includes('')) throw new Error('Unsupported content')

  return {
    text,
    urls,
    works: [...new Set(works)],
    blocks: [...getVisuals(labelled), ...images],
  }
}

function getOrderedAnswer(
  chat: Conversation,
  turn: z.infer<typeof turnSchema>,
) {
  const blocks = prepareLayoutBlocks(
    turn.blocks,
    turn.answer,
    turn.kind === 'Correction',
  )
  const citations = blocks.flatMap((block) =>
    block.kind === 'quote' && block.url ? [block.url] : [],
  )

  return {
    text: turn.answer,
    urls: [...new Set(citations)],
    works: [],
    blocks: turn.images,
    layout: {
      conversationId: chat.id,
      answerId: turn.id,
      original: turn.answer,
      blocks,
    },
  }
}

export async function previewConversation(
  chat: Conversation,
  source: ReturnType<typeof createEditionSource>,
  signal: AbortSignal,
) {
  const { edition } = source
  const turns = chat.turns.map((value) => turnSchema.safeParse(value).data)
  const pages = new Map<number, ReturnType<typeof source.loadWords>>()

  async function locate(reference: string) {
    const passage = parseStudyPassage(reference)

    if (!passage || passage.start !== passage.end)
      throw new Error('Check reference')

    const aayah = formatPassage(passage)
    const [page] = await getPassagePages(source, passage, signal)

    if (!page) throw new Error('Missing page')

    const tokens = pages.get(page) ?? source.loadWords(page, { signal })
    pages.set(page, tokens)
    const words = (await tokens).flatMap(({ ref, text }) =>
      ref && getAayahReference(ref) === aayah ? [text] : [],
    )

    if (!words.length) throw new Error('Missing passage')

    return {
      passage: { ...passage, location: { edition, page } },
      excerpt: words.join(' '),
    }
  }

  return Promise.all(
    turns.map(async (turn, index) => {
      const number = index + 1

      if (!turn || turns.filter((other) => other?.id === turn.id).length !== 1)
        return { number, message: `Rejected turn ${number}` }

      const parent = turns.findIndex(
        (other) => other && other.id === turn.parentId,
      )
      const linked = turn.kind === 'Follow-up' || turn.kind === 'Correction'
      const ambiguous = linked
        ? parent < 0 || parent >= index
        : Boolean(turn.parentId)

      if (!turn.answer.trim() || turn.kind === 'Review' || ambiguous)
        return { number, message: `Manual review · ${turn.question}` }

      try {
        const answer =
          chat.version === 2 ? getOrderedAnswer(chat, turn) : getAnswer(turn)
        const matches = await Promise.all(
          [...new Set(turn.references)].map(locate),
        )

        if (!matches.length)
          return {
            number,
            message: `Draft · Missing passage · ${turn.question}`,
          }

        const relation = linked ? `${turn.kind} to ${parent + 1}` : turn.kind
        const [id, parentId] = await Promise.all([
          getImportId(['Qaf', chat.id, turn.id]),
          turn.parentId ? getImportId(['Qaf', chat.id, turn.parentId]) : null,
        ])
        const question = questionSchema.parse({
          id,
          parent_id: parentId,
          answer: answer.text,
          ...(turn.question.length > questionLimit
            ? { question: chat.title, personal_note: turn.question }
            : { question: turn.question }),
          edition: null,
          page: null,
          surah: null,
          aayah: null,
          word: null,
          passages: matches.map(({ passage }) => passage),
          capture_details: {
            summary: ['Qaf', chat.title, relation, chat.id, turn.id].join(
              ' · ',
            ),
            qaf_works: answer.works,
            blocks: answer.blocks,
            qaf_layout: 'layout' in answer ? answer.layout : undefined,
          },
          answer_support: {
            quotation: '',
            memory_cue: '',
            sources: answer.urls.map((url) => ({
              id: crypto.randomUUID(),
              kind: 'web',
              url,
            })),
          },
        })

        return { number, turn, answer, matches, relation, question }
      } catch {
        signal.throwIfAborted()

        return {
          number,
          message:
            'Draft · Check references or content · ' +
            turn.references.join(', ') +
            ' · ' +
            turn.question,
        }
      }
    }),
  )
}
