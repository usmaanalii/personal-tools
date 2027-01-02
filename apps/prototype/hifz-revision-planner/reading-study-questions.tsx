import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { useRef, useState } from 'react'
import { chapters } from '../src/features/mushaf/surah-names'
import { formatBookDate } from './book-date'
import { pageKey, type BookPage, type Reading } from './enrolment'
import { type CurrentMark, sortMarks } from './practice'
import { getAssignedPassage } from './practice-passages'
import { compareReadings, readingTime } from './reading-insights'
import { dueLabel } from './reading-link'
import {
  backButton,
  bookRow,
  rowSummary,
  summaryCount,
  primaryButton,
} from './recitation-styles'
import { studyPath } from '../src/features/study/study-question-client'
import {
  coverWords,
  getDraftAnswers,
  getTerms,
  useDraftWords,
} from './draft-words'
import { draftDialog, draftOverlay, WordPreview } from './word-preview'
import {
  getPrompt,
  type ReadingDrafts,
  type useReadingDrafts,
  useSavedPrompts,
} from './reading-drafts'
import { PromptCheck, SavedQuestionLink } from './saved-question-link'
import { QafResearch } from './qaf-research'

function pendingMarks(read: Reading, { rows }: ReadingDrafts) {
  return sortMarks(read.marks ?? []).filter(
    ({ ref }) => !rows.some((row) => row.ref === ref && row.edits === null),
  )
}

export function OutstandingDrafts({
  pages,
  drafts,
  onEmpty,
}: {
  readonly pages: readonly BookPage[]
  readonly drafts: ReturnType<typeof useReadingDrafts>
  readonly onEmpty: () => void
}) {
  const [active, setActive] = useState('')
  const summary = useRef<HTMLElement>(null)
  const review = useRef<HTMLButtonElement>(null)
  const groups = pages
    .flatMap((page) =>
      page.completions.map((read) => {
        const storage = drafts.forReading(page, read.scheduled_date)
        const key = pageKey(page) + read.scheduled_date

        return {
          key,
          page,
          read,
          storage,
          count: pendingMarks(read, storage).length,
        }
      }),
    )
    .filter(({ key, count }) => count || key === active)
    .sort((a, b) => compareReadings(b.read, a.read))
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const research = groups.flatMap((group) => group.storage.research)
  const ready = research.filter((job) => job.kind).length
  const waiting = research.filter(
    (job) => !job.kind && Date.parse(job.deadline) > Date.now(),
  ).length
  const firstReady = groups.find((group) =>
    group.storage.research.some((job) => job.kind),
  )

  if (!groups.length) return null

  return (
    <details className={bookRow}>
      <summary ref={summary} className={rowSummary}>
        <span>Study drafts</span>

        <small className={summaryCount}>
          {total} {total === 1 ? 'question' : 'questions'}
        </small>
      </summary>

      {ready + waiting > 0 && (
        <div className="flex items-center justify-between gap-2 bg-book-wash px-3 py-2 text-sm">
          <div>
            <strong className="font-book-slab text-base">Qaf research</strong>

            <div role="status">
              {ready} ready · {waiting} waiting
            </div>
          </div>

          {firstReady && (
            <button
              type="button"
              className={backButton}
              onClick={() => review.current?.click()}
            >
              Review <Icon name="next" />
            </button>
          )}
        </div>
      )}

      {groups.map(({ key, page, read, storage, count }) => (
        <ReadingStudyQuestions
          key={key}
          reviewTrigger={key === firstReady?.key ? review : null}
          page={page}
          read={read}
          storage={storage}
          onReview={(open) => {
            if (!open && !total) onEmpty()
            else if (!open && !count) summary.current?.focus()

            setActive(open ? key : '')
          }}
        />
      ))}
    </details>
  )
}

export function ReadingStudyQuestions({
  reviewTrigger,
  onReview,
  requested,
  onReturn,
  page,
  read,
  storage,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly requested?: string | null
  readonly onReturn?: () => void
  readonly onReview?: (open: boolean) => void
  readonly reviewTrigger?: React.RefObject<HTMLButtonElement | null> | null
  readonly storage: ReadingDrafts
}) {
  const { marks } = read
  const { rows: changes } = storage

  const accepted = changes.filter((item) => item.question_id)
  const returning = accepted.find((row) => row.id === requested)
  const trigger = useRef<HTMLButtonElement>(null)
  const link = useRef<HTMLAnchorElement>(null)
  const returnY = useRef<number | null>(null)

  if (!marks?.length && !accepted.length) return null

  const drafts = pendingMarks(read, storage)
  const pending = `${drafts.length} ${drafts.length === 1 ? 'draft' : 'drafts'}`
  const count = accepted.length
    ? `${accepted.length} saved · ${pending}`
    : pending
  const reading = [
    `Page ${page.page}`,
    `${formatBookDate(read.completed_date)} ${read.completed_date.slice(0, 4)}`,
    readingTime(read),
    dueLabel(read),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <DialogRoot
      defaultOpen={!!returning}
      onOpenChange={(open) => {
        if (open) onReview?.(true)
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          ref={reviewTrigger ?? trigger}
          aria-label={
            onReview ? undefined : `Study questions, ${count}, ${reading}`
          }
          className="flex w-full min-h-11 cursor-pointer items-center gap-2 border-0 border-t border-dashed border-book-rule bg-transparent px-0 text-start font-sans text-sm font-semibold text-book-mark hover:bg-book-wash"
        >
          <span>{onReview ? reading : 'Study questions'}</span>

          <span className="ms-auto shrink-0 text-book-ink">
            {onReview ? pending : count}
          </span>

          <Icon name="next" />
        </button>
      </DialogTrigger>

      <DialogContent
        className={draftDialog}
        onOpenAutoFocus={(event) => {
          if (!returning || !link.current || !trigger.current) return

          event.preventDefault()
          let ancestor = trigger.current.closest('details')

          while (ancestor) {
            ancestor.open = true
            ancestor = ancestor.parentElement?.closest('details') ?? null
          }

          link.current.focus({ preventScroll: true })
          const key = `hifz:scroll:${returning.id}`

          try {
            const y = sessionStorage.getItem(key)
            sessionStorage.removeItem(key)

            if (y !== null) returnY.current = Number(y)
            else trigger.current.scrollIntoView({ block: 'center' })
          } catch {
            trigger.current.scrollIntoView({ block: 'center' })
          }

          onReturn?.()
        }}
        onCloseAutoFocus={(event) => {
          if (onReview && !drafts.length) event.preventDefault()

          onReview?.(false)
          const y = returnY.current

          if (y === null || !trigger.current) return

          event.preventDefault()
          returnY.current = null
          trigger.current.focus({ preventScroll: true })
          window.scrollTo(0, y)
        }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
          <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
            Study questions
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close study questions" />
          </DialogClose>
        </header>

        <p className="mt-0 mb-3 text-sm text-book-muted">{reading}</p>

        <div className="flex items-center justify-between gap-2 border-0 border-t border-solid border-book-rule py-3">
          <strong className="font-book-slab">
            {chapters[page.first_aayah[0] - 1]} · {getAssignedPassage(page)}
          </strong>

          <span
            role={accepted.length ? 'status' : undefined}
            className="text-end text-sm text-book-muted"
          >
            {count}
          </span>
        </div>

        {accepted.map((row) => (
          <a
            key={row.id}
            href={`${studyPath}?question=${row.id}`}
            ref={returning === row ? link : undefined}
            onClick={() => {
              try {
                sessionStorage.setItem(
                  `hifz:scroll:${row.id}`,
                  String(window.scrollY),
                )
              } catch {
                // Without tab storage the return link still locates the reading.
              }
            }}
            className={`${backButton} w-full justify-between`}
          >
            Open in Study
            <span>{row.ref}</span>
          </a>
        ))}

        <DraftList page={page} drafts={drafts} storage={storage} />
      </DialogContent>
    </DialogRoot>
  )
}

function DraftList({
  page,
  drafts,
  storage,
}: {
  readonly page: BookPage
  readonly drafts: readonly CurrentMark[]
  readonly storage: ReadingDrafts
}) {
  const { rows: changes, keep } = storage
  const [active, setActive] = useState('')
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<readonly CurrentMark['ref'][]>([])
  const [reviewing, setReviewing] = useState('')
  const later = useRef<HTMLButtonElement>(null)
  const { data: originals, isError, refetch } = useDraftWords(page, drafts)
  const answers = changes.filter((change) =>
    drafts.some((draft) => draft.ref === change.ref),
  )
  const terms = getTerms([
    ...(originals ?? []).map((word) => word.text),
    ...answers.flatMap((change) => getDraftAnswers(change.edits)),
  ])

  const [failure, setFailure] = useState<'save' | 'dismiss' | 'changed'>()
  const prompts = useSavedPrompts(drafts.length > 0)

  function getMatch(ref: CurrentMark['ref']) {
    const edits = answers.find((row) => row.ref === ref)?.edits
    const question = edits?.question ?? getPrompt(ref)

    return prompts.data?.find(
      (item) => item.word === ref && item.question === question,
    )
  }

  const saveLabel = selected.some(getMatch)
    ? 'Save another copy'
    : 'Save to Study'

  async function submit(action: 'save' | 'dismiss') {
    const initiator = document.activeElement
    setSaving(true)
    setFailure(undefined)
    const results = await Promise.all(
      selected.map(async (ref) => {
        try {
          if (action === 'dismiss') {
            await keep({ ref, edits: null })
            return
          }

          const original = originals?.find((item) => item.ref === ref)

          if (!original) return { ref, changed: false }

          const result = await storage.accept(original)

          return result === 'changed' ? { ref, changed: true } : undefined
        } catch {
          return { ref, changed: false }
        }
      }),
    )
    const failedRefs = results
      .filter((item) => item !== undefined)
      .map((item) => item.ref)

    setSaving(false)
    setSelected(failedRefs)

    if (results.some((item) => item?.changed)) setFailure('changed')
    else if (failedRefs.length) setFailure(action)
    else if (
      document.activeElement === initiator ||
      document.activeElement === document.body
    )
      later.current?.focus()
  }

  return (
    <>
      {drafts.map(({ ref, kind }) => {
        const [, aayah, word] = ref.split(':')
        const saved =
          answers.find((item) => item.ref === ref)?.edits ?? undefined
        const question = getPrompt(ref)
        const research =
          saved?.capture_details?.comparison ??
          saved?.capture_details?.explanation
        const match = getMatch(ref)
        const job = storage.research.find((item) => item.ref === ref)
        const language = saved ? undefined : 'ar'
        const prompt = originals
          ? (saved?.question ?? question)
          : `Word ${word} · Aayah ${aayah}`

        return (
          <div
            key={ref}
            className="border-0 border-t border-solid border-book-rule py-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={saving}
                  className="m-0 size-5 accent-book-ink"
                  checked={selected.includes(ref)}
                  onChange={(event) => {
                    setFailure(undefined)
                    setSelected(
                      event.target.checked
                        ? [...selected, ref]
                        : selected.filter((item) => item !== ref),
                    )
                  }}
                />

                <strong>
                  {ref} · {kind}
                </strong>
              </label>

              {originals && (job?.kind || reviewing === ref) && (
                <QafResearch
                  page={page}
                  originals={originals}
                  words={originals.filter((word) => word.ref === ref)}
                  storage={storage}
                  disabled={saving}
                  review={ref}
                  onOpenChange={(open) => setReviewing(open ? ref : '')}
                />
              )}

              {job && !job.kind && Date.parse(job.deadline) > Date.now() && (
                <span className="text-sm text-book-muted">Qaf · Waiting</span>
              )}
            </div>

            <p
              lang={originals ? language : 'en'}
              dir="auto"
              className="my-2 wrap-anywhere font-serif text-2xl leading-loose"
            >
              {coverWords(prompt, terms)}
            </p>

            {match && <SavedQuestionLink id={match.id} word={ref} />}

            <div className="flex flex-wrap items-center justify-end gap-x-3">
              <span className="me-auto text-sm text-book-muted">
                {research ? `Qaf ${research.entry.type}` : 'Missing word'}
              </span>

              {['Preview', 'Edit'].map((action) => (
                <DialogRoot
                  key={action}
                  open={active === action + ref}
                  onOpenChange={(open) => {
                    if (saving) return

                    setActive(open ? action + ref : '')
                    if (!open && isError) void refetch()
                  }}
                >
                  <DialogTrigger
                    disabled={saving}
                    className={`${backButton} mt-0! min-w-11`}
                    aria-label={`${action} ${ref}`}
                  >
                    {action}
                  </DialogTrigger>

                  <DialogContent
                    overlayClassName={draftOverlay}
                    className={draftDialog}
                  >
                    <WordPreview
                      page={page}
                      marks={drafts}
                      target={ref}
                      originals={originals}
                      unavailable={isError}
                      question={saved?.question ?? question}
                      edit={action === 'Edit'}
                      changes={saved}
                      otherAnswers={answers
                        .filter((item) => item.ref !== ref)
                        .flatMap((item) => getDraftAnswers(item.edits))}
                      saving={saving}
                      onKeep={async (edits) => {
                        setSaving(true)

                        try {
                          await keep({ ref, edits })
                          setActive('')
                        } finally {
                          setSaving(false)
                        }
                      }}
                    />
                  </DialogContent>
                </DialogRoot>
              ))}
            </div>
          </div>
        )
      })}

      {!drafts.length && !changes.some((item) => item.question_id) && (
        <p role="status">All drafts dismissed.</p>
      )}

      {failure === 'changed' && (
        <p role="alert">
          Drafts changed on another device. Review {selected.join(', ')} before
          saving.
        </p>
      )}

      {failure && failure !== 'changed' && (
        <p role="alert">
          Couldn’t {failure} {selected.join(', ')}. Your drafts are still here.
        </p>
      )}

      {drafts.length > 0 && <PromptCheck prompts={prompts} />}

      {selected.length > 0 && originals && (
        <QafResearch
          page={page}
          originals={originals}
          storage={storage}
          words={originals.filter(({ ref }) => selected.includes(ref))}
          disabled={saving}
        />
      )}

      {drafts.length > 0 && (
        <button
          type="button"
          className={`${primaryButton} w-full disabled:cursor-default disabled:bg-book-muted`}
          disabled={
            !selected.length || !originals || !prompts.isSuccess || saving
          }
          onClick={() => submit('save')}
        >
          {failure === 'save' ? 'Retry failed' : saveLabel}
        </button>
      )}

      <div className="flex flex-wrap justify-between border-0 border-t border-solid border-book-rule">
        <DialogClose ref={later} className={backButton}>
          Review later
        </DialogClose>

        {drafts.length > 0 && (
          <button
            type="button"
            disabled={!selected.length || saving}
            className={`${backButton} disabled:cursor-default disabled:text-book-muted`}
            onClick={() => submit('dismiss')}
          >
            Dismiss selected
          </button>
        )}
      </div>
    </>
  )
}
