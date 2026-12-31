import { ZodError } from 'zod'
import { startDiagnostic, type ToolFailure } from '../src/app/diagnostics'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { ChapterFailure } from '../src/features/quran/chapter-failure'
import { getChapters } from '../src/features/quran/quran-api'
import {
  type createStudyQuestionClient,
  type StudyQuestion,
  StudySessionExpiredError,
} from '../src/features/study/study-question-client'

export class CaptureInputError extends Error {}

type Reason =
  | 'missing-chapter'
  | 'unexpected'
  | 'range-resolution'
  | 'unsupported-delivery'
  | 'timeout'
  | 'no-response'
  | 'missing-asset'
  | 'malformed-asset'
  | 'wrong-identity'
  | 'missing-group'
  | 'discontinuous-references'

function getAssetReason(error: unknown) {
  if (error instanceof TypeError) return 'no-response'
  if (!(error instanceof Error)) return
  if (
    error.cause === 'missing-asset' ||
    error.cause === 'wrong-identity' ||
    error.cause === 'malformed-asset'
  )
    return error.cause

  if (
    error instanceof SyntaxError ||
    error instanceof ZodError ||
    error instanceof RangeError
  )
    return 'malformed-asset'

  return undefined
}

function getException(error: unknown) {
  if (error instanceof ReferenceError) return 'ReferenceError'
  if (error instanceof DOMException) return 'DOMException'
  if (error instanceof ChapterFailure) return 'ChapterFailure'
  if (error instanceof TypeError) return 'TypeError'
  if (error instanceof ZodError) return 'ZodError'
  if (error instanceof SyntaxError) return 'SyntaxError'
  if (error instanceof RangeError) return 'RangeError'

  return 'Error'
}

function getOwnedFrame(line: string) {
  const base = `${window.location.origin}${import.meta.env.BASE_URL}`
  const location = line.match(
    /(?:@|\(|at )((?:https?:\/\/|file:\/\/|\/).+):([0-9]+:[0-9]+)\)?$/,
  )
  const path = location?.[1]

  if (!path) return

  const directory = `${base}assets/`
  const asset = path.startsWith(directory) && path.slice(directory.length)

  if (
    asset &&
    /^(?:main|quran-api|use-study-questions|quran-questions-recall-page)-[\w-]{8}\.js$/.test(
      asset,
    )
  )
    return `${asset}:${location[2]}`

  if (
    !path.startsWith(base) &&
    !path.startsWith('file:///') &&
    !path.startsWith('/')
  )
    return

  const source = path.match(
    /\/((?:mushaf-pages|quran-foundation-source|study-mushaf-location|study-passages|verify-occurrences|verify-comparison|verify-sequence|study-import|prepare-import|reader-client|study-question-client)\.ts)(?:\?[^:]*)?$/,
  )?.[1]

  return source ? `${source}:${location[2]}` : undefined
}

function getFrames(error: unknown) {
  if (!(error instanceof Error)) return []

  return (
    error.stack
      ?.split('\n')
      .flatMap((line) => {
        const frame = getOwnedFrame(line)

        return frame ? [`Frame ${frame}`] : []
      })
      .slice(0, 3) ?? []
  )
}

function startReport(operation: 'preview-import' | 'save-import') {
  const context = startDiagnostic()
  let timeline: readonly string[] = []
  let failure: Pick<ToolFailure, 'reference' | 'summary'> | undefined

  function record(step: string) {
    timeline = [...timeline.slice(-7), step]
  }

  function fail(
    step: string,
    error: unknown,
    reason: Reason | ChapterFailure | 'save-failed',
  ) {
    if (!context || failure) return

    const details =
      reason instanceof ChapterFailure ? reason.details : [`Reason ${reason}`]
    if (!details) return

    record(`${step} failed`)
    const summary = [
      ...context.header,
      `Operation ${operation}`,
      ...details,
      `Exception ${getException(error)}`,
      ...getFrames(error),
      `Timeline ${timeline.join(', ')}`,
      ...context.footer,
    ].join('\n')

    failure = { reference: context.reference, summary }
  }

  return {
    get failure() {
      return failure
    },
    context,
    fail,
    record,
  }
}

export function getImportSignal(caller: AbortSignal) {
  return AbortSignal.any([caller, AbortSignal.timeout(30_000)])
}

export async function saveImportedQuestion(
  client: Pick<ReturnType<typeof createStudyQuestionClient>, 'save'>,
  question: StudyQuestion,
  caller: AbortSignal,
) {
  const report = startReport('save-import')
  const signal = getImportSignal(caller)

  try {
    await client.save(question, signal)

    return undefined
  } catch (error) {
    caller.throwIfAborted()
    if (error instanceof StudySessionExpiredError) throw error

    report.fail(
      'study-service',
      signal.reason ?? error,
      signal.aborted ? 'timeout' : 'save-failed',
    )
    if (!report.failure) throw error

    return report.failure
  }
}

export function startImportAttempt(
  edition: Parameters<typeof createEditionSource>[0],
) {
  const report = startReport('preview-import')
  const { context, fail, record } = report
  const source = createEditionSource(edition)
  let ordinal = 0

  async function loadChapters(signal: AbortSignal) {
    try {
      const chapters = await getChapters(signal, context)
      record('catalogue ok')

      return chapters
    } catch (error) {
      if (error instanceof ChapterFailure)
        fail('catalogue', error.cause ?? error, error)

      throw error
    }
  }

  async function resolveRange(pages: Promise<number[]>) {
    try {
      const result = await pages
      record('range ok')

      return result
    } catch (error) {
      fail(
        'range',
        error,
        source.pageCount === 1 ? 'unsupported-delivery' : 'range-resolution',
      )

      throw error
    }
  }

  async function loadWords(page: number, options: { signal: AbortSignal }) {
    const family =
      edition === 'foundation-1441h' ? 'foundation-words' : 'static-words'
    const step = `${family} ${++ordinal}`

    try {
      const words = await source.loadWords(page, options)
      record(`${step} ok`)

      return words
    } catch (error) {
      if (options.signal.reason?.name === 'TimeoutError')
        fail(step, options.signal.reason, 'timeout')

      options.signal.throwIfAborted()
      fail(step, error, getAssetReason(error) ?? 'unexpected')

      throw error
    }
  }

  return {
    get failure() {
      return report.failure
    },
    resolveRange,
    fail,
    loadChapters,
    source: { ...source, loadWords },
  }
}

export type ImportAttempt = ReturnType<typeof startImportAttempt>
