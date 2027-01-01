import {
  CaptureInputError,
  startImportAttempt,
  getImportSignal,
  type ImportAttempt,
} from '../src/features/study/import-attempt'
import { getImportId, getImportPositions, parseCapture } from './study-import'
import { verifyOccurrences } from './verify-occurrences'
import {
  verifyComparison,
  verifyExplanation,
} from '../src/features/study/verify-comparison'
import { verifySequence } from './verify-sequence'

type Capture = Extract<
  ReturnType<typeof parseCapture>,
  { success: true }
>['data']

async function verifyCapture(
  entry: Capture,
  original: string,
  attempt: ImportAttempt,
  signal: AbortSignal,
) {
  if (entry.version === 1) {
    const positions = await getImportPositions(entry, signal, attempt)

    return {
      entry,
      positions,
      support: {
        quotation: entry.quotation,
        memory_cue: entry.memoryCue,
        sources: entry.sources.map((source) => ({
          ...source,
          id: crypto.randomUUID(),
        })),
      },
    }
  }

  switch (entry.type) {
    case 'explanation': {
      const { spans, passages } = await verifyExplanation(
        entry,
        attempt,
        signal,
      )

      return { verified: { original, entry, spans }, passages }
    }
    case 'comparison': {
      const { matches, passages } = await verifyComparison(
        entry,
        attempt,
        signal,
      )

      return { verified: { original, entry, matches }, passages }
    }
    case 'sequence': {
      const { passages } = await verifySequence(
        entry,
        attempt.source.edition,
        signal,
        undefined,
        attempt,
      )

      return { verified: { original, entry }, passages }
    }
    case 'occurrences': {
      const { hits, passages } = await verifyOccurrences(entry, attempt, signal)

      return { verified: { original, entry, hits }, passages }
    }
  }
}

export async function prepareImport(
  raw: string,
  edition: Parameters<typeof startImportAttempt>[0],
  caller: AbortSignal,
) {
  const signal = getImportSignal(caller)
  const attempt = startImportAttempt(edition)
  let value: unknown

  try {
    value = JSON.parse(raw)
  } catch {
    return { errors: ['Paste one valid JSON object.'] }
  }

  try {
    const parsed = parseCapture(value)

    if (!parsed.success)
      return {
        errors: parsed.error.issues.map(
          ({ path, message }) => `${path.join('.') || 'Capture'} · ${message}`,
        ),
      }

    const [id, verified] = await Promise.all([
      getImportId(parsed.data),
      verifyCapture(parsed.data, raw, attempt, signal),
    ])

    signal.throwIfAborted()

    return { preview: { id, ...verified } }
  } catch (error) {
    caller.throwIfAborted()

    if (error instanceof CaptureInputError) return { errors: [error.message] }

    attempt.fail(
      'preview',
      signal.reason ?? error,
      signal.aborted ? 'timeout' : 'unexpected',
    )

    return { failure: attempt.failure }
  }
}
