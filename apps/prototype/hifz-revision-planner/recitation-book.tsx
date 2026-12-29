import { Icon } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import { AccountBook } from './account-book'
import type { BookAccount } from './enrolment'
import { MistakeHistory, Practice } from './mistake-history'
import { PagePreview, PassagePreview, PreviewReading } from './passage-preview'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '../src/features/mushaf/reading-menu-links'
import { getAssignedPassage } from './practice-passages'
import { ReviewMarks, type SavedReview } from './review-marks'
import { LedgerProgression } from './ledger-progression'
import { LedgerCalendar } from './ledger-calendar'
import { PrototypePageMenu } from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import {
  buildPage,
  formatDate,
  marks,
  getSampleRange,
  type RecitationPageNumber,
  samplePages,
  sampleMarkedPage,
  today,
  weekStart,
} from './recitation-fixture'

import {
  backButton,
  bookTitle,
  detail,
  paragraph,
  primaryButton,
  subheading,
  tabButton,
  viewHeading,
} from './recitation-styles'

const destinations = ['Today', 'Progression', 'Mistake history'] as const

type Flow =
  | { readonly kind: 'new'; readonly page: 291 | 292 }
  | { readonly kind: 'practice' }
  | {
      readonly kind: 'review'
      readonly page: RecitationPageNumber
      readonly date: number
    }

const sampleReview = { page: 291, date: today, marks }

function getOpeningDestination(view: RecitationView) {
  if (view === 'Practice') return 'Mistake history'
  if (view === 'Mistake history' || view === 'Progression') return view

  return 'Today'
}

function getOpeningFlow(view: RecitationView): Flow | undefined {
  if (view === 'New page') return { kind: 'new', page: 291 }
  if (view === 'Practice') return { kind: 'practice' }
  if (view === 'Review marks' || view === 'Completed')
    return { kind: 'review', page: 291, date: today }

  return undefined
}

type RecitationView =
  | (typeof destinations)[number]
  | 'empty'
  | 'New page'
  | 'Practice'
  | 'Review marks'
  | 'Completed'

const saveLocally = async () => {}

type SampleProps = {
  readonly save?: () => Promise<void>
  readonly initialView?: RecitationView
}

export function RecitationBook({
  accountId,
  getToken,
  ...sample
}: SampleProps & {
  readonly accountId?: string | undefined
  readonly getToken?: BookAccount['getToken'] | undefined
}) {
  const reading = useReadingControls('Hifz Revision Planner')

  return (
    <main className="recitation-book relative box-border min-h-dvh [body:has(:is(#root,#storybook-root)>&)]:m-0 ps-[max(clamp(1.75rem,6vw,4rem),calc((100%-53rem)/2))] pe-[max(clamp(0.65rem,3vw,2rem),calc((100%-55rem)/2))] bg-book-paper bg-[image:linear-gradient(var(--color-book-square)_1px,transparent_1px),linear-gradient(90deg,var(--color-book-square)_1px,transparent_1px)] bg-size-[0.75rem_0.75rem] before:pointer-events-none before:absolute before:inset-y-0 before:left-[max(clamp(0.55rem,2.5vw,1.6rem),calc((100%-56rem)/2))] before:border-0 before:border-s-4 before:border-double before:border-book-margin pt-[1.4rem] pb-8 font-[system-ui,sans-serif] leading-normal text-book-ink **:box-border selection:bg-book-wash selection:text-book-mark book-focus:outline-3 book-focus:outline-solid book-focus:outline-offset-2 book-focus:outline-book-mark">
      <div className="flex items-start justify-between gap-2 font-book-slab">
        <h1
          className={`${bookTitle} flex items-center gap-2`}
          style={
            accountId ? { fontSize: 'clamp(1rem,4.5vw,1.4rem)' } : undefined
          }
        >
          <PrototypeLogo name="recitation" className="size-9 shrink-0" />
          Hifz Revision Planner
        </h1>

        <PrototypePageMenu>
          <ReadingMenuLinks reading={reading} />
        </PrototypePageMenu>
      </div>

      <PreviewReading value={reading}>
        <BookContent
          accountId={accountId}
          getToken={getToken}
          sample={sample}
        />
      </PreviewReading>
    </main>
  )
}

function BookContent({
  accountId,
  getToken,
  sample,
}: {
  readonly accountId: string | undefined
  readonly getToken: BookAccount['getToken'] | undefined
  readonly sample: SampleProps
}) {
  if (accountId && getToken)
    return (
      <AccountBook key={accountId} accountId={accountId} getToken={getToken} />
    )

  return <SampleBook {...sample} />
}

function SampleBook({
  save = saveLocally,
  initialView = 'Today',
}: SampleProps) {
  const [selected, setSelected] = useState(291)
  const [enrolled, setEnrolled] = useState<
    readonly ReturnType<typeof buildPage>[]
  >(initialView === 'empty' || initialView === 'New page' ? [] : samplePages)
  const [flow, setFlow] = useState<Flow | undefined>(() =>
    getOpeningFlow(initialView),
  )
  const [repetitions, setRepetitions] = useState<
    Readonly<Record<number, number>>
  >(initialView === 'Practice' ? { 291: 1 } : {})
  const focusNewRow = useRef(false)
  const primary = useRef<HTMLDivElement>(null)
  const [destination, setDestination] = useState<(typeof destinations)[number]>(
    getOpeningDestination(initialView),
  )
  const [reviews, setReviews] = useState<readonly SavedReview[]>(
    initialView === 'Practice' ||
      initialView === 'Mistake history' ||
      initialView === 'Completed'
      ? [sampleReview]
      : [],
  )
  const reviewing = flow?.kind === 'review' ? flow : undefined
  const adding = flow?.kind === 'new' ? flow : undefined
  const nextPage = enrolled.length === 0 ? 291 : 292
  const canAddPage = !enrolled.some(({ page }) => page === nextPage)
  const nextPassage = adding && getSampleRange(adding.page)
  const practiceCount = repetitions[selected] ?? 0
  const origin = useRef<HTMLButtonElement>(null)
  const practiceTrigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const pages = enrolled.map((entry) => ({
    ...entry,
    reads: [
      ...entry.reads,
      ...reviews
        .filter((review) => review.page === entry.page)
        .map((review) => review.date),
    ],
  }))
  const selectedReviews = reviews.filter((review) => review.page === selected)
  const matchesPracticeExample =
    selected === 291 &&
    selectedReviews.some(
      (review) =>
        review.date === today &&
        marks.every(({ aayah }) =>
          review.marks.some((mark) => mark.aayah === aayah && mark.events > 0),
        ),
    )
  const entry = pages.find(({ page }) => page === selected)
  const finished = reviews.find(
    (review) =>
      review.page === reviewing?.page && review.date === reviewing.date,
  )

  useLayoutEffect(() => {
    if (flow?.kind === 'practice') origin.current ??= practiceTrigger.current

    if (flow) {
      heading.current?.focus()
      return
    }

    if (focusNewRow.current) {
      primary.current
        ?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
        ?.focus()
      focusNewRow.current = false
      origin.current = null
      return
    }

    origin.current?.focus({ preventScroll: true })
    origin.current = null
  }, [flow])

  return (
    <>
      <p className={`${paragraph} text-[0.8rem] text-book-muted`}>
        Sample book · changes last until you reload
      </p>

      <div ref={primary} hidden={Boolean(flow)}>
        <nav
          className="mt-[0.65rem] flex flex-wrap gap-x-[0.7rem] border-0 border-b border-solid border-book-rule"
          aria-label="Hifz Revision Planner"
        >
          {destinations.map((name) => (
            <button
              type="button"
              key={name}
              className={tabButton}
              aria-current={destination === name ? 'page' : undefined}
              onClick={() => setDestination(name)}
            >
              {name}
            </button>
          ))}
        </nav>

        <h2 className={viewHeading}>{destination}</h2>

        {destination === 'Today' && (
          <>
            <p className={paragraph}>
              {formatDate(today)} · Week of {formatDate(weekStart)}
            </p>

            {pages.length > 0 && (
              <LedgerCalendar
                pages={pages}
                selected={selected}
                onSelect={setSelected}
                hasReview={(page, date) =>
                  reviews.some(
                    (review) => review.page === page && review.date === date,
                  )
                }
                onReview={(entry, date, trigger) => {
                  origin.current = trigger
                  setSelected(entry.page)
                  setFlow({ kind: 'review', page: entry.page, date })
                }}
              />
            )}

            {pages.length > 0 && (
              <details className={detail}>
                <summary className="min-h-11 cursor-pointer font-book-slab font-bold">
                  Sample previews
                </summary>

                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <strong>Past mistakes</strong>

                  <PagePreview record={sampleMarkedPage} />
                </div>

                <p className={paragraph}>
                  Solid underlines show mistakes, dotted ones show peeks and
                  dashed ones show tashkeel.
                </p>

                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <strong>Partial passage · 17:89–96</strong>

                  <PassagePreview range={getSampleRange(291, true)} />
                </div>
              </details>
            )}

            {canAddPage && (
              <section
                className={`${detail} flex flex-wrap items-center justify-between gap-x-3 gap-y-2`}
                aria-label="Start a page"
              >
                <div>
                  {pages.length === 0 && (
                    <h3 className={subheading}>No pages in your book yet</h3>
                  )}

                  <p className="my-[0.3rem] max-w-[65ch]">
                    Page {nextPage} · Al-Isrāʾ
                  </p>
                </div>

                <button
                  type="button"
                  className={primaryButton}
                  aria-label={pages.length ? `New page ${nextPage}` : undefined}
                  onClick={(event) => {
                    origin.current = event.currentTarget
                    setFlow({ kind: 'new', page: nextPage })
                  }}
                >
                  <Icon name="add" /> New page
                </button>
              </section>
            )}
          </>
        )}

        {destination === 'Progression' && (
          <LedgerProgression
            pages={pages}
            selected={entry}
            onSelect={setSelected}
          />
        )}

        {destination === 'Mistake history' && (
          <MistakeHistory
            page={selected}
            reviews={selectedReviews}
            repetitions={practiceCount}
            returnTarget={practiceTrigger}
            onPractice={(trigger) => {
              origin.current = trigger
              setFlow({ kind: 'practice' })
            }}
          />
        )}
      </div>

      {adding && nextPassage && (
        <>
          <button
            type="button"
            className={backButton}
            aria-label="Back to Today"
            onClick={() => setFlow(undefined)}
          >
            <Icon name="back" /> Today
          </button>

          <h2 className={viewHeading} tabIndex={-1} ref={heading}>
            New page
          </h2>

          <dl className="mx-0 my-4 [&>div]:grid [&>div]:grid-cols-[1fr_2fr] [&>div]:gap-[0.65rem] [&>div]:border-0 [&>div]:border-be [&>div]:border-solid [&>div]:border-book-rule [&>div]:py-[0.55rem] [&_dd]:m-0 [&_dd]:wrap-anywhere [&_dd]:font-book-mono [&_dd]:text-book-muted">
            <div>
              <dt>Page</dt>

              <dd>{adding.page} · Al-Isrāʾ</dd>
            </div>

            <div>
              <dt>Passage</dt>

              <dd>{getAssignedPassage(nextPassage)}</dd>
            </div>

            <div>
              <dt>Start date</dt>

              <dd>{formatDate(today)}</dd>
            </div>
          </dl>

          <PassagePreview range={nextPassage} />

          <h3 className={subheading}>Day 1 of 7</h3>

          <p className={paragraph}>
            Memorise today. Six daily recitations follow.
          </p>

          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              focusNewRow.current = true
              setEnrolled((current) => [
                ...current,
                buildPage(adding.page, today),
              ])
              setSelected(adding.page)
              setFlow(undefined)
            }}
          >
            <Icon name="play" /> Start today
          </button>
        </>
      )}

      {flow?.kind === 'practice' && entry && (
        <>
          <button
            type="button"
            className={backButton}
            aria-label="Back to Mistake history"
            onClick={() => setFlow(undefined)}
          >
            <Icon name="back" /> Mistake history
          </button>

          <h2 className={viewHeading} tabIndex={-1} ref={heading}>
            Practice
          </h2>

          <Practice
            page={entry.page}
            repetitions={practiceCount}
            recommended={matchesPracticeExample}
            log={() =>
              setRepetitions((current) => ({
                ...current,
                [selected]: Math.min((current[selected] ?? 0) + 1, 3),
              }))
            }
          />
        </>
      )}

      {reviewing && (
        <ReviewMarks
          headingRef={heading}
          onBack={() => setFlow(undefined)}
          page={reviewing.page}
          date={reviewing.date}
          finished={finished}
          sampleMarks={initialView === 'Review marks' && reviewing.page === 291}
          save={save}
          onSaved={(review) => setReviews((current) => [...current, review])}
        />
      )}
    </>
  )
}
