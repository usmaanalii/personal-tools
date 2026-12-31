import type { ProblemDetailsSchema } from '@scratch-pages/api-contracts/error'
import { chapterProblems } from '@scratch-pages/api-contracts/quran-reading'
import { z } from 'zod'
import type { startDiagnostic } from '../../app/diagnostics'

const requestIdSchema = z.uuidv4()

export type ChapterProgress = {
  readonly beforeRequest?: true
  readonly response?: Response
}

type ChapterOutcome =
  | { readonly reason: 'client-configuration' | 'no-response' }
  | ({ readonly reason: 'timeout' } & ChapterProgress)
  | {
      readonly reason: 'json' | 'schema' | 'empty'
      readonly response: Response
    }
  | {
      readonly reason: 'http'
      readonly response: Response
      readonly problem: z.output<typeof ProblemDetailsSchema> | undefined
    }

export class ChapterFailure extends Error {
  readonly diagnostic
  readonly details

  constructor(
    context: ReturnType<typeof startDiagnostic>,
    message: string,
    outcome: ChapterOutcome,
    cause?: unknown,
  ) {
    super(message, { cause })

    if (!context) return

    const { reason } = outcome
    const response = 'response' in outcome ? outcome.response : undefined
    const requested =
      reason !== 'client-configuration' &&
      !(reason === 'timeout' && outcome.beforeRequest)
    const problem = reason === 'http' ? outcome.problem : undefined
    const requestId = requestIdSchema.safeParse(
      response?.headers.get('X-Request-Id'),
    ).data
    const approved =
      problem &&
      problem.status === response?.status &&
      chapterProblems.get(problem.status)?.code === problem.code
    this.details = [
      `Reason ${reason}`,
      `Status ${response?.status ?? 'unknown'}`,
      ...(requestId ? [`Request ${requestId}`] : []),
      ...(approved ? [`Problem ${problem.code}`] : []),
      [
        'Milestones started',
        ...(requested ? ['requested'] : []),
        ...(response ? ['responded'] : []),
        ...(['schema', 'empty'].includes(reason) ? ['decoded'] : []),
      ].join(', '),
    ]
    const summary = [
      ...context.header,
      'Operation load-chapters',
      ...this.details,
      ...context.footer,
    ].join('\n')

    this.diagnostic = { reference: context.reference, summary }
  }
}
