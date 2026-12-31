import { useEffect, useRef, useState } from 'react'
import { occurrenceKey } from '@scratch-pages/api-contracts/quran-reading'
import {
  CoverageLookupRequestSchema,
  type CoverageLookupRequest,
  type CoveragePageResponse,
} from '@scratch-pages/api-contracts/quran-coverage'
import { InvalidQuranCursor, lookupCoverage } from './quran-api'

type LookupQuery = Pick<CoverageLookupRequest, 'mode' | 'query'>
type WordResult = Extract<CoveragePageResponse, { mode: 'word' }> & {
  readonly cursors: readonly string[]
}
type LookupResult = WordResult | Extract<CoveragePageResponse, { mode: 'root' }>
type Continuation = {
  request: { mode: 'word'; query: string; cursor: string }
  previous: WordResult
}
export type LookupAttempt =
  | { request: LookupQuery; previous?: never }
  | Continuation

export type LookupState =
  | { status: 'idle' | 'invalid' }
  | { status: 'pending'; attempt: LookupAttempt }
  | { status: 'ready'; result: LookupResult; submitted: LookupQuery }
  | { status: 'page_failed'; attempt: Continuation; expired: boolean }
  | { status: 'failed'; submitted: LookupQuery }

function parseLookupPage(
  { request, previous }: LookupAttempt,
  next: CoveragePageResponse,
): LookupResult {
  if (next.mode === 'root') return next

  if (next.nextCursor !== null)
    CoverageLookupRequestSchema.shape.cursor.parse(next.nextCursor)

  const items = [...(previous?.items ?? []), ...next.items]
  const positions = new Set(items.map(occurrenceKey))
  const cursors = previous ? [...previous.cursors, request.cursor] : []

  if (
    (previous && next.total !== previous.total) ||
    (next.nextCursor && cursors.includes(next.nextCursor)) ||
    positions.size !== items.length ||
    (next.total > 0 && next.items.length === 0) ||
    items.length > next.total ||
    Boolean(next.nextCursor) !== items.length < next.total
  ) {
    throw new Error('The lookup page is invalid.')
  }

  return { ...next, items, cursors }
}

function getLookupResult(state: LookupState) {
  if (state.status === 'ready') return state.result
  if (state.status === 'pending' || state.status === 'page_failed')
    return state.attempt.previous

  return undefined
}

export function useCoverageLookup() {
  const [state, setState] = useState<LookupState>({ status: 'idle' })
  const pending = useRef<AbortController | null>(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function search(attempt: LookupAttempt) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setState({ status: 'pending', attempt })

    const { mode, query } = attempt.request
    const submitted = { mode, query }
    try {
      const page = await lookupCoverage(attempt.request, controller.signal)
      if (controller.signal.aborted) return

      setState({
        status: 'ready',
        submitted,
        result: parseLookupPage(attempt, page),
      })
    } catch (error) {
      if (controller.signal.aborted) return

      const expired = error instanceof InvalidQuranCursor

      setState(
        attempt.previous
          ? { status: 'page_failed', attempt, expired }
          : { status: 'failed', submitted },
      )
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  function reset(status: 'idle' | 'invalid') {
    pending.current?.abort()
    setState({ status })
  }

  const result = getLookupResult(state)
  const continuation: Continuation | undefined =
    state.status === 'ready' && result?.mode === 'word' && result.nextCursor
      ? {
          request: {
            mode: 'word',
            query: state.submitted.query,
            cursor: result.nextCursor,
          },
          previous: result,
        }
      : undefined

  return { state, result, continuation, search, reset }
}
