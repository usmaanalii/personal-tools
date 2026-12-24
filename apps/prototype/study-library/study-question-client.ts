import { z } from 'zod'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { passageSchema } from './study-passages'

export const studyPath = `${import.meta.env.BASE_URL}study-library/`

export const questionLimit = 280
export const answerLimit = 16_000
export const topicLimit = 10
export const topicLength = 80
export const imageDescriptionLimit = 280
export const imageSizeLimit = 256 * 1024
const questionBatchSize = 100

const contentSchema = z.object({
  question: z.string().max(questionLimit),
  answer: z.string().max(answerLimit).nullable(),
  image_data: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/u)
    .max(349_554)
    .nullish(),
  image_description: z.string().max(imageDescriptionLimit).nullish(),
  passages: passageSchema.array().optional(),
})

export type QuestionContent = z.infer<typeof contentSchema>

const questionSchema = contentSchema.extend({
  id: z.uuid(),
  display_title: z.string().max(questionLimit).nullish(),
  favourite: z.boolean().optional(),
  topics: z.string().min(1).max(topicLength).array().max(topicLimit).optional(),
  personal_note: z.string().max(answerLimit).nullish(),
  page: z.number().int().nullable(),
  edition: z.enum(['qul-1421h', 'foundation-1441h']).nullable(),
  surah: z.number().int().nullable(),
  aayah: z.number().int().nullable(),
  word: wordReferenceSchema.nullable(),
})

export type StudyQuestion = z.infer<typeof questionSchema>

export type QuestionUpdate = Partial<
  Pick<
    StudyQuestion,
    'display_title' | 'answer' | 'favourite' | 'topics' | 'personal_note'
  >
>

type QuestionRequest =
  | { readonly method: 'GET'; readonly offset: number }
  | { readonly method: 'DELETE'; readonly id: string }
  | { readonly method: 'POST'; readonly question: StudyQuestion }
  | {
      readonly method: 'PATCH'
      readonly id: string
      readonly changes: QuestionUpdate
    }

export class StudySessionExpiredError extends Error {}

export function createStudyQuestionClient(
  accountId: string,
  getToken: () => Promise<string>,
) {
  async function request(signal: AbortSignal, operation: QuestionRequest) {
    const config = getSupabaseConfig()
    if (!config) throw new Error('Study Library is unavailable.')

    const token = await getToken().catch(() => {
      throw new StudySessionExpiredError(
        'Sign in again to access your questions.',
      )
    })
    signal.throwIfAborted()
    const url = new URL(
      '/rest/v1/prototype_study_questions',
      config.supabaseUrl,
    )

    if (operation.method === 'GET') {
      url.searchParams.set('order', 'created_at.desc,id.asc')
      url.searchParams.set('limit', String(questionBatchSize))
      url.searchParams.set('offset', String(operation.offset))
    }
    if ('id' in operation) {
      url.searchParams.set('id', `eq.${operation.id}`)
      url.searchParams.set('user_id', `eq.${accountId}`)
    }

    const body =
      operation.method === 'POST'
        ? { ...operation.question, user_id: accountId }
        : operation.method === 'PATCH'
          ? operation.changes
          : undefined

    const response = await fetch(url, {
      method: operation.method,
      headers: {
        authorization: `Bearer ${token}`,
        apikey: config.supabasePublishableKey,
        ...(body && { 'content-type': 'application/json' }),
        ...(operation.method !== 'GET' && {
          prefer:
            operation.method === 'POST'
              ? 'resolution=ignore-duplicates'
              : 'return=representation',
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

  return {
    async list(signal: AbortSignal) {
      let rows: readonly StudyQuestion[] = []
      let offset = 0
      while (true) {
        const response = await request(signal, { method: 'GET', offset })
        if (!response.ok) throw new Error('Could not load questions.')

        const batch = questionSchema.array().parse(await response.json())
        const knownIds = new Set(rows.map(({ id }) => id))
        rows = [...rows, ...batch.filter(({ id }) => !knownIds.has(id))]
        if (batch.length < questionBatchSize) return rows

        offset += batch.length
      }
    },
    async update(id: string, changes: QuestionUpdate, signal: AbortSignal) {
      const response = await request(signal, { method: 'PATCH', id, changes })
      if (!response.ok) throw new Error('Could not save changes.')

      const [updated] = questionSchema
        .array()
        .length(1)
        .parse(await response.json())
      if (!updated || updated.id !== id)
        throw new Error('Question unavailable.')

      return updated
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
    async save(question: StudyQuestion, signal: AbortSignal) {
      const response = await request(signal, { method: 'POST', question })
      if (!response.ok) throw new Error('Could not save question.')
    },
  }
}
