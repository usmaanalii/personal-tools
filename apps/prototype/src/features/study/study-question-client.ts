import { z } from 'zod'
import {
  savedComparisonSchema,
  savedExplanationSchema,
  savedOccurrencesSchema,
  savedSequenceSchema,
} from './qaf-comparison'
import { qafLayoutSchema } from './qaf-layout'
import { wordReferenceSchema } from '../mushaf/mushaf-source'
import { getSupabaseConfig } from '../../app/supabase-config'
import { passageSchema, studyEditionSchema } from './study-passages'
import { citationUrlSchema } from './study-source-url'
import {
  imageDataSchema,
  type VisualBlock,
  visualBlockSchema,
} from './study-visual-blocks'

export const studyPath = `${import.meta.env.BASE_URL}quran-questions-recall/`

export const questionLimit = 280
export const answerLimit = 16_000
export const topicLimit = 10
export const topicLength = 80
export const imageDescriptionLimit = 280
export const imageSizeLimit = 256 * 1024
export const citationLength = 280

const sourceIdentity = z.object({
  id: z.uuid(),
  checked: z.boolean().optional(),
})

const bookSource = z.object({
  kind: z.literal('book'),
  book: z.string().min(1).max(citationLength),
  author: z.string().min(1).max(citationLength),
  locator: z.string().min(1).max(citationLength),
})

const webSource = z.object({
  kind: z.literal('web'),
  url: citationUrlSchema,
})

export const suppliedSourceSchema = z.discriminatedUnion('kind', [
  bookSource,
  webSource,
])
const sourceSchema = z.discriminatedUnion('kind', [
  sourceIdentity.extend(bookSource.shape),
  sourceIdentity.extend(webSource.shape),
])
const questionBatchSize = 100

const contentSchema = z.object({
  question: z.string().max(questionLimit),
  answer: z.string().max(answerLimit).nullable(),
  image_data: imageDataSchema.nullish(),
  image_description: z.string().max(imageDescriptionLimit).nullish(),
  passages: passageSchema.array().optional(),
  capture_details: z
    .object({
      summary: z.string().max(answerLimit),
      qaf_works: z.string().min(1).max(citationLength).array(),
      blocks: visualBlockSchema.array().optional(),
      qaf_layout: qafLayoutSchema.optional(),
      comparison: savedComparisonSchema.optional(),
      explanation: savedExplanationSchema.optional(),
      occurrences: savedOccurrencesSchema.optional(),
      sequence: savedSequenceSchema.optional(),
      unlinked_references: z
        .object({
          reference: z.string().max(citationLength),
          word: z.string().max(citationLength).optional(),
          message: z.string().max(citationLength),
        })
        .array()
        .optional(),
    })
    .nullish(),
  answer_support: z
    .object({
      quotation: z.string().max(answerLimit),
      memory_cue: z.string().max(answerLimit),
      sources: sourceSchema.array(),
      checked_comparison_sources: z.array(z.int().positive()).optional(),
    })
    .nullish(),
})

export type QuestionContent = z.infer<typeof contentSchema>

const wordLinks = z.array(
  z.object({ id: z.uuid(), occurrence: wordReferenceSchema }),
)

export const questionSchema = contentSchema.extend({
  reading: z
    .array(z.object({ page: z.int().positive() }))
    .max(1)
    .optional(),
  prototype_quran_questions_recall__word_links: wordLinks.optional(),
  id: z.uuid(),
  parent_id: z.uuid().nullish(),
  answer_revision: z.uuid().optional(),
  archived_answers: z
    .object({
      answer: z.string().max(answerLimit),
      superseded_at: z.iso.datetime({ offset: true }),
    })
    .array()
    .optional(),
  display_title: z.string().max(questionLimit).nullish(),
  favourite: z.boolean().optional(),
  topics: z.string().min(1).max(topicLength).array().max(topicLimit).optional(),
  personal_note: z.string().max(answerLimit).nullish(),
  page: z.number().int().nullable(),
  edition: studyEditionSchema.nullable(),
  surah: z.number().int().nullable(),
  aayah: z.number().int().nullable(),
  word: wordReferenceSchema.nullable(),
})

const vocabularyQuestionSchema = questionSchema.required({
  prototype_quran_questions_recall__word_links: true,
})

export type StudyQuestion = z.infer<typeof questionSchema>

export function getSavedAnswer({ capture_details: details }: StudyQuestion) {
  return (
    details?.comparison ??
    details?.explanation ??
    details?.occurrences ??
    details?.sequence
  )
}

const positionSchema = questionSchema.pick({ id: true }).extend({
  created_at: z.iso.datetime({ offset: true }),
})
type Position = z.infer<typeof positionSchema>

const summarySchema = positionSchema.extend({
  question: questionSchema.shape.question,
  display_title: questionSchema.shape.display_title,
})

export type QuestionUpdate = Partial<
  Pick<
    StudyQuestion,
    | 'display_title'
    | 'image_data'
    | 'image_description'
    | 'passages'
    | 'answer'
    | 'answer_support'
    | 'favourite'
    | 'topics'
    | 'personal_note'
  >
>

const wordPromptSchema = questionSchema
  .pick({ id: true, word: true, question: true })
  .extend({ matches: savedComparisonSchema.shape.matches.nullish() })

type QuestionPage = 'summaries' | 'full' | 'vocabulary' | 'library' | 'prompts'

type QuestionRequest =
  | {
      readonly method: 'POST'
      readonly append: { turn_id: string; images: readonly VisualBlock[] }
    }
  | { readonly method: 'DELETE'; readonly linkId: string }
  | {
      readonly method: 'POST'
      readonly link: {
        readonly question_id: string
        readonly occurrence: string
      }
    }
  | {
      readonly method: 'GET'
      readonly after: Position | undefined
      readonly page: QuestionPage
    }
  | { readonly method: 'GET'; readonly id: string }
  | { readonly method: 'DELETE'; readonly id: string }
  | {
      readonly method: 'POST'
      readonly question: StudyQuestion
      readonly reportInsert?: true
    }
  | {
      readonly method: 'PATCH'
      readonly id: string
      readonly changes: QuestionUpdate
      readonly revision: string | undefined
    }

export class StudySessionExpiredError extends Error {}
export class StudyAnswerChangedError extends Error {}

function getRequestPath(operation: QuestionRequest) {
  if ('append' in operation)
    return '/rest/v1/rpc/prototype_quran_questions_recall__append_qaf_images'

  return 'link' in operation || 'linkId' in operation
    ? '/rest/v1/prototype_quran_questions_recall__word_links'
    : '/rest/v1/prototype_quran_questions_recall__questions'
}

function buildQuestionBody(operation: QuestionRequest, accountId: string) {
  if ('append' in operation) return operation.append
  if (operation.method === 'PATCH') return operation.changes
  if (operation.method !== 'POST') return undefined

  return {
    ...('link' in operation ? operation.link : operation.question),
    answer_revision: undefined,
    reading: undefined,
    user_id: accountId,
  }
}

export function createStudyQuestionClient(
  accountId: string,
  getToken: () => Promise<string>,
) {
  async function request(signal: AbortSignal, operation: QuestionRequest) {
    const config = getSupabaseConfig()
    if (!config) throw new Error('Quran Questions & Recall is unavailable.')

    const token = await getToken().catch(() => {
      throw new StudySessionExpiredError(
        'Sign in again to access your questions.',
      )
    })
    signal.throwIfAborted()
    const url = new URL(getRequestPath(operation), config.supabaseUrl)

    if (operation.method !== 'POST')
      url.searchParams.set('user_id', `eq.${accountId}`)

    if ('page' in operation) {
      url.searchParams.set('order', 'created_at.desc,id.asc')
      url.searchParams.set('limit', String(questionBatchSize))
    }

    if ('page' in operation && operation.page === 'library')
      url.searchParams.set('select', '*,reading:prototype_hifz__drafts(page)')

    if ('page' in operation && operation.page === 'vocabulary')
      url.searchParams.set(
        'select',
        '*,prototype_quran_questions_recall__word_links(id,occurrence)',
      )

    if ('page' in operation && operation.page === 'summaries')
      url.searchParams.set('select', Object.keys(summarySchema.shape).join(','))

    if ('page' in operation && operation.page === 'prompts')
      url.searchParams.set(
        'select',
        'id,created_at,word,question,matches:capture_details->comparison->matches',
      )

    if ('after' in operation && operation.after) {
      const { created_at, id } = operation.after

      url.searchParams.set(
        'or',
        `(created_at.lt.${created_at},and(created_at.eq.${created_at},id.gt.${id}))`,
      )
    }

    if ('linkId' in operation)
      url.searchParams.set('id', `eq.${operation.linkId}`)

    if ('id' in operation) url.searchParams.set('id', `eq.${operation.id}`)

    if (operation.method === 'PATCH' && operation.revision)
      url.searchParams.set('answer_revision', `eq.${operation.revision}`)

    const body = buildQuestionBody(operation, accountId)

    const response = await fetch(url, {
      method: operation.method,
      headers: {
        authorization: `Bearer ${token}`,
        apikey: config.supabasePublishableKey,
        ...(body && { 'content-type': 'application/json' }),
        ...(operation.method !== 'GET' &&
          !('append' in operation) && {
            prefer: [
              operation.method === 'POST' && 'resolution=ignore-duplicates',
              (operation.method !== 'POST' || 'reportInsert' in operation) &&
                'return=representation',
            ]
              .filter(Boolean)
              .join(','),
          }),
      },
      body: body ? JSON.stringify(body) : null,
      cache: 'no-store',
      signal,
    })

    if (response.status === 401)
      throw new StudySessionExpiredError(
        'Sign in again to access your questions.',
      )

    return response
  }

  async function readPage(
    signal: AbortSignal,
    after: Position | undefined,
    page: QuestionPage,
  ) {
    const result = await request(signal, { method: 'GET', page, after })
    const missingLink =
      page === 'library' &&
      result.status === 400 &&
      z.object({ code: z.literal('PGRST200') }).safeParse(await result.json())
        .success
    const response = missingLink
      ? await request(signal, { method: 'GET', page: 'full', after })
      : result

    if (!response.ok) throw new Error('Could not load questions.')

    const data = z
      .array(z.unknown())
      .max(questionBatchSize)
      .parse(await response.json())
    const next =
      data.length === questionBatchSize
        ? positionSchema.parse(data.at(-1))
        : undefined

    return { data, next }
  }

  async function listPages<T extends Pick<StudyQuestion, 'id'>>(
    signal: AbortSignal,
    page: QuestionPage,
    schema: z.ZodType<T>,
  ) {
    let rows: readonly T[] = []
    let after: Position | undefined

    while (true) {
      const { data, next } = await readPage(signal, after, page)
      const batch = schema.array().parse(data)
      const knownIds = new Set(rows.map(({ id }) => id))
      rows = [...rows, ...batch.filter(({ id }) => !knownIds.has(id))]

      if (!next) return rows
      if (knownIds.has(next.id))
        throw new Error('Question page did not advance.')

      after = next
    }
  }

  return {
    listWordPrompts(signal: AbortSignal) {
      return listPages(signal, 'prompts', wordPromptSchema)
    },
    async getQuestion(id: string, signal: AbortSignal) {
      const response = await request(signal, {
        method: 'GET',
        id: questionSchema.shape.id.parse(id),
      })
      if (!response.ok) throw new Error('Could not load question.')

      const [question] = questionSchema
        .array()
        .max(1)
        .parse(await response.json())

      if (question && question.id !== id)
        throw new Error('Unexpected question.')

      return question ?? null
    },
    async listSummaries(signal: AbortSignal, cursor: string | null = null) {
      const after =
        cursor === null ? undefined : positionSchema.parse(JSON.parse(cursor))
      const { data, next } = await readPage(signal, after, 'summaries')
      const rows = summarySchema.array().parse(data)

      return {
        items: rows.map(({ id, question, display_title }) => ({
          id,
          title: display_title ?? question,
        })),
        next: next ? JSON.stringify(next) : null,
      }
    },
    async unlinkWord(linkId: string, signal: AbortSignal) {
      const response = await request(signal, { method: 'DELETE', linkId })

      if (!response.ok) throw new Error('Could not unlink question.')
    },
    async linkWord(
      questionId: string,
      occurrence: string,
      signal: AbortSignal,
    ) {
      const response = await request(signal, {
        method: 'POST',
        link: { question_id: questionId, occurrence },
      })

      if (!response.ok) throw new Error('Could not link question.')
    },
    async list(
      signal: AbortSignal,
      page: Exclude<QuestionPage, 'summaries' | 'prompts'> = 'full',
    ) {
      const schema =
        page === 'vocabulary' ? vocabularyQuestionSchema : questionSchema

      return listPages<StudyQuestion>(signal, page, schema)
    },
    async update(
      question: StudyQuestion,
      changes: QuestionUpdate,
      signal: AbortSignal,
    ) {
      const { id, answer_revision } = question
      const editsAnswer = 'answer' in changes || 'answer_support' in changes

      if (editsAnswer && !answer_revision) throw new StudyAnswerChangedError()

      const revision = editsAnswer ? answer_revision : undefined
      const response = await request(signal, {
        method: 'PATCH',
        id,
        changes,
        revision,
      })
      if (!response.ok) throw new Error('Could not save changes.')

      const [updated] = questionSchema
        .array()
        .max(1)
        .parse(await response.json())
      if (!updated && revision) throw new StudyAnswerChangedError()
      if (!updated || updated.id !== id)
        throw new Error('Question unavailable.')

      return question.reading
        ? { ...updated, reading: question.reading }
        : updated
    },
    async remove(id: string, signal: AbortSignal) {
      const response = await request(signal, { method: 'DELETE', id })
      if (!response.ok) throw new Error('Could not remove question.')

      const [removed] = questionSchema
        .array()
        .max(1)
        .parse(await response.json())
      if (removed && removed.id !== id) throw new Error('Unexpected question.')

      return removed
    },
    async importQuestion(
      question: StudyQuestion,
      signal: AbortSignal,
    ): Promise<'saved' | 'updated' | 'skipped'> {
      const response = await request(signal, {
        method: 'POST',
        question,
        reportInsert: true,
      })
      if (!response.ok) throw new Error('Could not import question.')

      const rows = z
        .object({ id: z.literal(question.id) })
        .array()
        .max(1)
        .parse(await response.json())

      if (rows.length) return 'saved'

      const images = question.capture_details?.blocks?.filter(
        (block) => block.kind === 'image' && block.attachment,
      )

      if (!images?.length) return 'skipped'

      const update = await request(signal, {
        method: 'POST',
        append: { turn_id: question.id, images },
      })

      if (!update.ok) throw new Error('Could not add screenshots.')

      return z.boolean().parse(await update.json()) ? 'updated' : 'skipped'
    },
    async save(question: StudyQuestion, signal: AbortSignal) {
      const response = await request(signal, { method: 'POST', question })
      if (!response.ok) throw new Error('Could not save question.')
    },
  }
}
