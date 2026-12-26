import { Button, IconButton } from '@scratch-pages/ui'
import { occurrenceKey } from '@scratch-pages/api-contracts/quran-reading'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  CoverageLookupRequestSchema,
  type CoverageDictionaryStatus,
  type CoverageLookupRequest,
  type CoveragePageResponse,
} from '@scratch-pages/api-contracts/quran-coverage'
import {
  InvalidQuranCursor,
  lookupCoverage,
} from '../src/features/quran/quran-api'

type LookupQuery = Pick<CoverageLookupRequest, 'mode' | 'query'>
type WordResult = Extract<CoveragePageResponse, { mode: 'word' }> & {
  readonly cursors: readonly string[]
}
type LookupResult = WordResult | Extract<CoveragePageResponse, { mode: 'root' }>
type Continuation = {
  request: { mode: 'word'; query: string; cursor: string }
  previous: WordResult
}
type LookupAttempt = { request: LookupQuery; previous?: never } | Continuation

type LookupState =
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

function lookupStatus(state: LookupState) {
  switch (state.status) {
    case 'idle':
      return ''
    case 'invalid':
      return 'Enter an Arabic word or root.'
    case 'pending':
      return state.attempt.previous ? 'Loading more occurrences…' : 'Searching…'
    case 'ready': {
      const { result } = state
      if (result.total === 0) return 'No Corpus occurrences found.'
      if (result.total === 1) return '1 Corpus occurrence'

      const count = `${result.total} Corpus occurrences`
      if (result.mode === 'word' && result.items.length < result.total)
        return `${count}, showing ${result.items.length}`
      return count
    }
    case 'failed':
      return 'Lookup temporarily unavailable.'
    case 'page_failed':
      if (state.expired) return 'Restart the lookup to see current results.'

      return 'More occurrences could not be loaded.'
  }
}

function dictionaryStatus(match: CoverageDictionaryStatus) {
  if (match.status !== 'indexed')
    return {
      missing: 'No indexed match',
      no_key: 'No lexical key',
      unknown: 'Unknown',
      temporarily_unavailable: 'Temporarily unavailable',
    }[match.status]

  const entries =
    match.count === 1 ? '1 indexed match' : `${match.count} indexed matches`
  const basis = match.basis === 'root' ? 'root association' : 'lemma match'

  return `${entries} (${basis})`
}

export function QuranCoverageLookup() {
  const [state, setState] = useState<LookupState>({ status: 'idle' })
  const pending = useRef<AbortController | null>(null)
  const status = useRef<HTMLParagraphElement>(null)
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

  function resumeLookup(attempt: LookupAttempt) {
    status.current?.focus()
    void search(attempt)
  }

  function clearQueryError(query: string) {
    if (state.status !== 'invalid') return

    if (CoverageLookupRequestSchema.shape.query.safeParse(query).success)
      setState({ status: 'idle' })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const query = fields.get('query')
    const mode = fields.get('mode') === 'root' ? 'root' : 'word'
    const input = CoverageLookupRequestSchema.safeParse({ mode, query })
    if (!input.success) {
      pending.current?.abort()
      setState({ status: 'invalid' })
      event.currentTarget.querySelector('input')?.focus()
      return
    }
    void search({ request: input.data })
  }

  const result = getLookupResult(state)

  const retryPage = state.status === 'page_failed' && !state.expired && (
    <Button
      variant="ghost"
      size="compact"
      icon="retry"
      onClick={() => resumeLookup(state.attempt)}
    >
      Retry loading more
    </Button>
  )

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

  return (
    <section className="my-8" aria-labelledby="coverage-lookup">
      <h2
        id="coverage-lookup"
        className="font-ui-heading text-xl font-semibold"
      >
        Lookup
      </h2>

      <form onSubmit={submit} noValidate className="grid max-w-sm gap-2">
        <label htmlFor="coverage-mode">Lookup type</label>

        <select id="coverage-mode" name="mode" className="ui-field">
          <option value="word">Word form</option>

          <option value="root">Exact root</option>
        </select>

        <label htmlFor="coverage-query">Arabic query</label>

        <div className="flex items-center gap-2">
          <input
            id="coverage-query"
            name="query"
            lang="ar"
            dir="rtl"
            required
            maxLength={64}
            className="ui-field flex-1"
            aria-invalid={state.status === 'invalid'}
            onChange={(event) => clearQueryError(event.currentTarget.value)}
            aria-describedby={
              state.status === 'invalid'
                ? 'coverage-query-status coverage-query-help'
                : 'coverage-query-help'
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.nativeEvent.isComposing)
                event.preventDefault()
            }}
          />

          <IconButton type="submit" icon="search" label="Search" />
        </div>

        <p id="coverage-query-help" className="m-0 text-sm text-ui-muted">
          Word lookup ignores short vowels. Exact root lookup uses the Corpus
          root spelling.
        </p>
      </form>

      <p id="coverage-query-status" role="status" tabIndex={-1} ref={status}>
        {lookupStatus(state)}
      </p>

      {state.status === 'failed' && (
        <Button
          variant="ghost"
          size="compact"
          icon="retry"
          onClick={() => resumeLookup({ request: state.submitted })}
        >
          Retry lookup
        </Button>
      )}

      {result && <CoverageResults result={result} />}

      {continuation && (
        <Button
          variant="ghost"
          size="compact"
          icon="add"
          onClick={() => resumeLookup(continuation)}
        >
          Load more occurrences
        </Button>
      )}

      {state.status === 'page_failed' && (
        <div className="flex flex-wrap gap-2">
          {retryPage}

          <Button
            variant="ghost"
            size="compact"
            icon="reset"
            onClick={() =>
              resumeLookup({
                request: { mode: 'word', query: state.attempt.request.query },
              })
            }
          >
            Restart lookup
          </Button>
        </div>
      )}
    </section>
  )
}

function CoverageResults({ result }: { result: CoveragePageResponse }) {
  return (
    <>
      {result.mode === 'word' && (
        <ol className="space-y-2 pl-5">
          {result.items.map(
            ({ chapter, verse, position, spelling, analyses }) => (
              <li key={occurrenceKey({ chapter, verse, position })}>
                <bdi lang="ar" dir="rtl">
                  {spelling}
                </bdi>{' '}
                <span>
                  {chapter}:{verse}, word {position}
                </span>
                {analyses.map((analysis) => (
                  <fieldset
                    key={analysis.segment}
                    className="my-2 min-w-0 rounded-ui-card border border-ui-border bg-ui-surface p-3"
                  >
                    <legend className="px-1">
                      Corpus segment {analysis.segment}
                    </legend>

                    <p className="my-1">
                      Root{' '}
                      {analysis.root ? (
                        <bdi lang="ar" dir="rtl">
                          {analysis.root}
                        </bdi>
                      ) : (
                        'absent'
                      )}
                      {' · '}
                      Lemma{' '}
                      {analysis.lemma ? (
                        <bdi lang="ar" dir="rtl">
                          {analysis.lemma}
                        </bdi>
                      ) : (
                        'absent'
                      )}
                      {analysis.lemmaVariant &&
                        ` (source variant ${analysis.lemmaVariant})`}
                    </p>

                    <ul className="m-0 space-y-1 pl-5">
                      <li>Lane: {dictionaryStatus(analysis.lane)}</li>

                      <li>Mufradāt: {dictionaryStatus(analysis.mufradat)}</li>
                    </ul>
                  </fieldset>
                ))}
              </li>
            ),
          )}
        </ol>
      )}

      {result.mode === 'root' && (
        <div>
          <h3>
            <bdi lang="ar" dir="rtl">
              {result.root}
            </bdi>
          </h3>

          <ul className="space-y-2 pl-5">
            <li>Lane: {dictionaryStatus(result.lane)}</li>

            <li>Mufradāt: {dictionaryStatus(result.mufradat)}</li>
          </ul>
        </div>
      )}

      <p>Quran Foundation: Unmeasured for this query</p>
    </>
  )
}
