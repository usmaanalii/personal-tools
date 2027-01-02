import { Button, IconButton, Input } from '@scratch-pages/ui'
import { focusHeading } from '../focus-heading'
import { usePageKeys } from '@prototype/src/features/mushaf/use-page-keys'
import type { PageRange, Rating } from './session-storage'
import { useId, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import {
  validPage,
  pageCount,
} from '@prototype/src/features/mushaf/mushaf-pages'
import {
  getSavedAnswer,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { isEligibleForRecall, verifyPage } from '../mushaf/protected-page'
import {
  getAayahReference,
  getStudyPassageWord,
} from '@prototype/src/features/study/study-mushaf-location'
import { exposesAnswer } from '../mushaf/recall-targets'
import { getExcerptSpans } from '@prototype/src/features/study/verify-comparison'
import { readableArabic } from '@prototype/src/features/mushaf/mushaf-source'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import {
  MushafPage,
  type MushafSource,
} from '@prototype/src/features/mushaf/mushaf-page'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'

function getLocations(
  question: StudyQuestion,
  edition: MushafSource['edition'],
) {
  const primary =
    question.edition === edition && question.page
      ? [
          {
            page: question.page,
            word: question.word,
            reference: `${question.surah}:${question.aayah}`,
          },
        ]
      : []
  const linked = question.passages?.flatMap((passage) =>
    passage.location?.edition === edition
      ? [
          {
            page: passage.location.page,
            word: getStudyPassageWord(passage),
            reference: `${passage.surah}:${passage.start}`,
          },
        ]
      : [],
  )

  return [...primary, ...(linked ?? [])]
}

type Location = ReturnType<typeof getLocations>[number]

function compareLocations(a: Location, b: Location) {
  return (
    a.page - b.page ||
    (a.word ?? a.reference).localeCompare(b.word ?? b.reference, 'en', {
      numeric: true,
    })
  )
}

function getFirstLocation(
  question: StudyQuestion,
  { from, to, edition }: PageRange,
) {
  if (!isEligibleForRecall(question)) return undefined

  return getLocations(question, edition)
    .filter(({ page }) => page >= from && page <= to)
    .sort(compareLocations)[0]
}

function getCovered(
  questions: readonly StudyQuestion[],
  edition: MushafSource['edition'],
) {
  return questions.flatMap((question) =>
    getLocations(question, edition).flatMap(({ word }) => (word ? [word] : [])),
  )
}

export function getRangeSelection(
  questions: readonly StudyQuestion[],
  range: PageRange,
) {
  const locations = questions
    .flatMap((question) => {
      const location = getFirstLocation(question, range)

      return location ? [{ question, ...location }] : []
    })
    .sort(compareLocations)

  return {
    questions: locations.map(({ question }) => question),
    pages: [...new Set(locations.map(({ page }) => page))],
  }
}

export function RangeSetup({
  savedReview = false,
  questions,
  reading,
  initial,
  onStart,
}: {
  readonly initial: PageRange | undefined
  readonly savedReview?: boolean
  readonly questions: readonly StudyQuestion[]
  readonly reading: ReadingControls
  readonly onStart: (
    range: PageRange,
    entries: readonly StudyQuestion[],
  ) => void
}) {
  const edition = useReadingEdition()
  const fromId = useId()
  const toId = useId()
  const [from, setFrom] = useState(String(initial?.from ?? ''))
  const [to, setTo] = useState(String(initial?.to ?? ''))
  const [entire, setEntire] = useState(savedReview)
  const range = {
    from: entire ? 1 : Number(from),
    to: entire ? pageCount : Number(to),
    edition,
  }
  const valid =
    validPage(range.from) && validPage(range.to) && range.from <= range.to
  const { questions: entries, pages } = getRangeSelection(questions, range)
  const size = savedReview ? pages.length : range.to - range.from + 1
  const preview = savedReview ? pages[0] : range.from

  function getStatus() {
    if (!entire && (!from || !to)) return 'Enter a start and end page.'
    if (!valid) return `Enter pages 1–${pageCount} in reading order.`
    if (!entries.length && entire) return 'No saved flags in this edition.'
    if (!entries.length && savedReview)
      return 'No saved flags in this range. Try other pages or the entire Mushaf.'
    if (!entries.length) return 'No answered questions in this range.'

    return `${size} ${size === 1 ? 'page' : 'pages'} · ${entries.length} ${entries.length === 1 ? 'question' : 'questions'}`
  }

  return (
    <div className="grid gap-3">
      {savedReview && (
        <label className="grid max-w-sm gap-1">
          Review scope
          <select
            className="ui-field w-full"
            value={entire ? 'all' : 'range'}
            onChange={(event) => setEntire(event.currentTarget.value === 'all')}
          >
            <option value="all">Entire Mushaf</option>

            <option value="range">Page range</option>
          </select>
        </label>
      )}

      {!entire && (
        <div className="grid max-w-sm grid-cols-2 gap-3">
          <label htmlFor={fromId} className="grid gap-1">
            From page
            <Input
              id={fromId}
              type="number"
              inputMode="numeric"
              value={from}
              onChange={(event) => setFrom(event.currentTarget.value)}
            />
          </label>

          <label htmlFor={toId} className="grid gap-1">
            To page
            <Input
              id={toId}
              type="number"
              inputMode="numeric"
              value={to}
              onChange={(event) => setTo(event.currentTarget.value)}
            />
          </label>
        </div>
      )}

      <p role="status" className="m-0 text-sm text-ui-muted">
        {getStatus()}
      </p>

      {valid && preview && entries.length > 0 && (
        <RangePreview
          key={`${edition}:${preview}:${range.from}:${range.to}`}
          initial={preview}
          range={range}
          savedReview={savedReview}
          reading={reading}
          questions={entries}
          onStart={() => onStart(range, entries)}
        />
      )}
    </div>
  )
}

function RangePreview({
  initial,
  range,
  savedReview,
  reading,
  questions,
  onStart,
}: {
  readonly initial: number
  readonly range: PageRange
  readonly savedReview: boolean
  readonly reading: ReadingControls
  readonly questions: readonly StudyQuestion[]
  readonly onStart: () => void
}) {
  const [page, setPage] = useState(initial)
  const canBrowse = !savedReview && range.from < range.to

  function turn(destination: number | undefined) {
    if (destination === undefined || !inRange(destination, range)) return

    setPage(destination)
  }

  return (
    <>
      {canBrowse && <RangeNavigation range={range} page={page} onTurn={turn} />}

      <RangePage
        number={page}
        edition={range.edition}
        reading={reading}
        questions={questions}
        onTurn={canBrowse ? turn : undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!canBrowse && <p className="m-0 font-semibold">Page {page}</p>}

          <Button className={canBrowse ? 'w-full' : ''} onClick={onStart}>
            {savedReview ? 'Start review' : 'Start range'}
          </Button>
        </div>
      </RangePage>
    </>
  )
}

function inRange(page: number, range: PageRange) {
  return page >= range.from && page <= range.to
}

export function getRangeLabel({ from, to }: PageRange) {
  return from === to ? `Page ${from}` : `Pages ${from}–${to}`
}

function RangeNavigation({
  practising = false,
  range,
  page,
  onTurn,
}: {
  readonly range: PageRange
  readonly page: number
  readonly onTurn: (number: number) => void
  readonly practising?: boolean
}) {
  usePageKeys(page, range.to, onTurn)

  return (
    <nav
      aria-label="Page navigation"
      className="flex items-center justify-between"
    >
      <IconButton
        icon="previous"
        label="Next page"
        disabled={page >= range.to}
        onClick={() => onTurn(page + 1)}
      />

      <div className="text-center tabular-nums" aria-live="polite">
        <h3
          key={page}
          className="m-0 text-lg font-semibold"
          tabIndex={-1}
          ref={practising ? focusHeading : undefined}
        >
          Page {page}
        </h3>

        <p className="m-0 text-sm text-ui-muted">{getRangeLabel(range)}</p>
      </div>

      <IconButton
        icon="next"
        label="Previous page"
        disabled={page <= range.from}
        onClick={() => onTurn(page - 1)}
      />
    </nav>
  )
}

export function RangeCard({
  available,
  flag,
  pause,
  reviewPages,
  range,
  current,
  pending,
  position,
  total,
  reading,
  retryFlagged,
  onRate,
}: {
  readonly available: readonly StudyQuestion[]
  readonly flag: ReactNode
  readonly pause: ReactNode
  readonly retryFlagged: boolean
  readonly reviewPages: readonly number[] | undefined
  readonly range: PageRange
  readonly current: StudyQuestion
  readonly pending: readonly StudyQuestion[]
  readonly position: number
  readonly total: number
  readonly reading: ReadingControls
  readonly onRate: (rating: Rating) => void
}) {
  const [revealed, setRevealed] = useState(false)
  const location = getFirstLocation(current, range)
  const [selected, select] = useState<Location>()
  const [browsePage, setBrowsePage] = useState<number>()
  const comparison = current.capture_details?.comparison

  if (!location) return null

  const shown = selected ?? location
  const number = browsePage ?? shown.page
  const canBrowse =
    !reviewPages && range.from < range.to && inRange(shown.page, range)

  function turn(destination: number | undefined) {
    if (destination === undefined || !inRange(destination, range)) return

    setRevealed(false)
    setBrowsePage(destination === shown.page ? undefined : destination)
  }

  const totalPages = reviewPages?.length ?? range.to - range.from + 1
  const pagePosition = reviewPages
    ? reviewPages.indexOf(location.page) + 1
    : location.page - range.from + 1
  const retryAction = retryFlagged ? (
    <Button variant="outline" onClick={() => onRate('again')}>
      Keep flagged
    </Button>
  ) : (
    <Button variant="outline" onClick={() => setRevealed(false)}>
      Try again
    </Button>
  )
  const answerActions = revealed ? (
    <>
      {retryAction}

      <Button onClick={() => onRate('recalled')}>Recalled</Button>
    </>
  ) : (
    <Button onClick={() => setRevealed(true)}>Reveal answer</Button>
  )

  return (
    <>
      {!canBrowse && (
        <h3
          tabIndex={-1}
          ref={focusHeading}
          className="m-0 flex flex-wrap items-baseline justify-between gap-x-3 font-semibold tabular-nums"
        >
          <span>
            Page {location.page} · Question {position} of {total}
          </span>

          {totalPages > 1 && (
            <span className="text-sm font-normal text-ui-muted">
              {pagePosition} of {totalPages} pages
            </span>
          )}
        </h3>
      )}

      {canBrowse && (
        <RangeNavigation practising range={range} page={number} onTurn={turn} />
      )}

      {comparison && !browsePage && (
        <div className="flex flex-wrap gap-2" dir="rtl">
          {getLocations(current, range.edition).map(
            (link) =>
              link.word && (
                <Button
                  key={link.word}
                  aria-pressed={shown.word === link.word}
                  variant="outline"
                  onClick={() => {
                    setRevealed(false)
                    select(link)
                  }}
                >
                  <bdi dir="ltr">{getAayahReference(link.word)}</bdi>
                </Button>
              ),
          )}
        </div>
      )}

      {browsePage ? (
        <>
          <RangePage
            number={browsePage}
            edition={range.edition}
            reading={reading}
            questions={available}
            onTurn={turn}
          />

          <div className="border-0 border-t border-solid border-ui-border pt-2">
            <p className="m-0 text-sm text-ui-muted">
              Question {position} of {total} · Page {shown.page}
            </p>

            <p className="m-0 font-semibold">Answers hidden</p>
          </div>

          <Button onClick={() => setBrowsePage(undefined)}>
            Return to question {position}
          </Button>
        </>
      ) : (
        <RangePage
          number={shown.page}
          progress={canBrowse && `Question ${position} of ${total}`}
          onTurn={canBrowse ? turn : undefined}
          edition={range.edition}
          reading={reading}
          questions={[current, ...pending]}
          active={{ current, revealed, location: shown, onRate }}
        >
          {answerActions}
        </RangePage>
      )}

      <div
        className={
          reviewPages
            ? 'flex flex-wrap gap-2'
            : '-mt-2 flex flex-wrap justify-center gap-4'
        }
      >
        {!browsePage && flag}

        {pause}
      </div>
    </>
  )
}

function RangePage({
  progress,
  onTurn,
  number,
  edition,
  reading,
  questions,
  active,
  children,
}: {
  readonly onTurn?: ((destination: number | undefined) => void) | undefined
  readonly progress?: ReactNode
  readonly number: number
  readonly edition: PageRange['edition']
  readonly reading: ReadingControls
  readonly questions: readonly StudyQuestion[]
  readonly active?: {
    readonly current: StudyQuestion
    readonly revealed: boolean
    readonly location: Location
    readonly onRate: (rating: Rating) => void
  }
  readonly children?: ReactNode
}) {
  const [source] = useState(() => createEditionSource(edition))
  const client = useAccountQueryClient()
  const page = useQuery(
    {
      queryKey: ['range', source.id, number, questions],
      queryFn: async ({ signal }) => {
        const comparisons = questions.flatMap((question) => {
          if (!question.capture_details?.comparison) return []

          return getLocations(question, edition).flatMap((link) =>
            link.page === number && link.word
              ? [getAayahReference(link.word)]
              : [],
          )
        })

        const { groups, printed } = await verifyPage(
          questions,
          source,
          number,
          false,
          signal,
          comparisons,
        )

        return {
          prompts: groups.flatMap((group) => group.prompts),
          words: printed.map((word) => ({ ...word, page: number })),
        }
      },
    },
    client,
  )

  if (page.isPending) return <p role="status">Loading page {number}…</p>
  if (page.isError)
    return (
      <div role="alert">
        <p>Page {number} could not be loaded.</p>

        <Button onClick={() => void page.refetch()}>Retry</Button>
      </div>
    )

  const { prompts, words } = page.data
  const location = active?.location
  const current = active?.current
  const saved = current && getSavedAnswer(current)
  const verified = prompts.find((prompt) => prompt.question.id === current?.id)
  const prompt =
    verified && 'prompt' in verified
      ? verified.prompt
      : (saved?.entry.recall.prompt ?? current?.question)
  const answer = saved?.entry.recall.reveal ?? current?.answer

  function getTargets(entries: readonly StudyQuestion[]) {
    const ids = new Set(entries.map((question) => question.id))
    const answers = entries.flatMap((question) => {
      const reveal =
        getSavedAnswer(question)?.entry.recall.reveal ?? question.answer

      return reveal ? [reveal] : []
    })

    const refs = [
      ...getCovered(entries, edition),
      ...answers
        .filter((text) => readableArabic.test(text))
        .flatMap((text) =>
          getExcerptSpans(words, text)
            .flat()
            .map((word) => word.ref),
        ),
      ...prompts.flatMap((item) =>
        ids.has(item.question.id) ? item.refs : [],
      ),
    ]
    const targets = words.filter((word) => refs.includes(word.ref))
    return {
      refs,
      exposes: (text: string) => exposesAnswer(text, targets, answers),
    }
  }

  const all = getTargets(questions)
  const pending = getTargets(
    questions.filter((question) => question.id !== current?.id),
  )
  const blocked = active?.revealed && answer && pending.exposes(answer)
  const covered = active?.revealed && !blocked ? pending.refs : all.refs

  return (
    <>
      {!active && children}

      <div
        className={`mx-auto w-full max-w-[max(18rem,calc((100dvh-16rem)*100/183))] ${onTurn ? '-my-2 [&_.mushaf-page-number]:hidden' : ''}`}
      >
        <MushafPage
          onPageSwipe={onTurn}
          number={number}
          source={source}
          reading={reading}
          concealedWords={covered}
          highlightedWords={location?.word ? [location.word] : []}
        />
      </div>

      {progress && (
        <p className="m-0 -mb-2 border-0 border-t border-solid border-ui-border pt-2 text-sm text-ui-muted">
          {progress}
        </p>
      )}

      {prompt && (
        <p className="m-0 wrap-anywhere font-semibold" dir="auto">
          {all.exposes(prompt) ? 'Recall the covered wording.' : prompt}
        </p>
      )}

      {blocked && active && (
        <>
          <p role="status">
            This answer would reveal another question. Shared words stay
            covered.
          </p>

          <Button onClick={() => active.onRate('skipped')}>
            Skip question
          </Button>
        </>
      )}

      {active?.revealed && !blocked && (
        <p dir="auto" tabIndex={-1} ref={focusHeading}>
          {answer}
        </p>
      )}

      {active && !blocked && children}
    </>
  )
}
