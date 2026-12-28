import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { defaultQulEdition } from '../../src/features/mushaf/mushaf-source'
import { historySchema, previewConversation } from '../study-history'

function createInbox() {
  const pending = new Map<string, StudyQuestion>()
  const library = new Map<string, StudyQuestion>()

  return {
    add(question: StudyQuestion) {
      if (pending.has(question.id) || library.has(question.id))
        return new Response(null, { status: 200 })

      pending.set(question.id, question)

      return new Response(null, { status: 201 })
    },
    review: {
      pending: () => Array.from(pending.values()),
      library: () => Array.from(library.values()),
      discard(id: string) {
        if (!pending.delete(id)) throw new Error('Missing pending answer')
      },
      confirm(id: string) {
        const question = pending.get(id)

        if (!question) throw new Error('Missing pending answer')

        library.set(id, question)
        pending.delete(id)
      },
    },
  }
}

export function createReviewDemo() {
  const first = createInbox()
  const second = createInbox()
  const tools = new Map([
    ['Bearer tool-a', first],
    ['Bearer tool-b', second],
  ])
  const sessions = new Map([
    ['session-a', first],
    ['session-b', second],
  ])

  return {
    async submit(request: Request) {
      const account = tools.get(request.headers.get('authorization') ?? '')

      if (!account) return new Response(null, { status: 401 })

      const bytes = await request.arrayBuffer()

      if (bytes.byteLength > 64 * 1024)
        return new Response(null, { status: 413 })

      const body: unknown = await new Response(bytes).json().catch(() => null)
      const batch = historySchema.safeParse(body).data
      const chat = batch?.conversations[0]

      if (
        chat?.version !== 2 ||
        batch?.conversations.length !== 1 ||
        chat.turns.length !== 1
      )
        return new Response(null, { status: 400 })

      const [row] = await previewConversation(
        chat,
        defaultQulEdition,
        request.signal,
      )

      if (!row?.question) return new Response(null, { status: 422 })

      const blocks = row.question.capture_details?.qaf_layout?.blocks

      if (
        row.turn.images.length ||
        blocks?.some((block) => block.kind === 'image' && block.attachment)
      )
        return new Response(null, { status: 400 })

      return account.add(row.question)
    },
    review(session: string) {
      const account = sessions.get(session)

      if (!account) throw new Error('Unauthorised')

      return account.review
    },
  }
}
