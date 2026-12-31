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
import type { BookPage, Reading } from './enrolment'
import { type CurrentMark, sortMarks } from './practice'
import { getAssignedPassage } from './practice-passages'
import { readingTime } from './reading-insights'
import { dueLabel } from './reading-link'
import { backButton } from './recitation-styles'
import {
  coverWords,
  type DraftChange,
  getTerms,
  useDraftWords,
} from './draft-words'
import { draftDialog, draftOverlay, WordPreview } from './word-preview'

export function ReadingStudyQuestions({
  page,
  read,
  changes,
  onChange,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly changes: readonly DraftChange[]
  readonly onChange: (changes: readonly DraftChange[]) => void
}) {
  const { marks } = read

  if (!marks?.length) return null

  const drafts = sortMarks(marks).filter(
    ({ ref }) =>
      !changes.some((change) => change.ref === ref && change.edits === null),
  )
  const count = `${drafts.length} ${drafts.length === 1 ? 'draft' : 'drafts'}`
  const reading = [
    `Page ${page.page}`,
    `${formatBookDate(read.completed_date)} ${read.completed_date.slice(0, 4)}`,
    readingTime(read),
    dueLabel(read),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Study questions, ${count}, ${reading}`}
          className="flex min-h-11 cursor-pointer items-center gap-2 border-0 border-t border-dashed border-book-rule bg-transparent px-0 font-sans text-sm font-semibold text-book-mark hover:bg-book-wash"
        >
          <span>Study questions</span>

          <span className="ms-auto text-book-ink">{count}</span>

          <Icon name="next" />
        </button>
      </DialogTrigger>

      <DialogContent className={draftDialog}>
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

          <span className="shrink-0 text-sm text-book-muted">{count}</span>
        </div>

        <DraftList
          page={page}
          drafts={drafts}
          changes={changes}
          onChange={onChange}
        />
      </DialogContent>
    </DialogRoot>
  )
}

function DraftList({
  page,
  drafts,
  changes,
  onChange,
}: {
  readonly page: BookPage
  readonly drafts: readonly CurrentMark[]
  readonly changes: readonly DraftChange[]
  readonly onChange: (changes: readonly DraftChange[]) => void
}) {
  const [selected, setSelected] = useState<readonly CurrentMark['ref'][]>([])
  const later = useRef<HTMLButtonElement>(null)
  const { data: originals, isError, refetch } = useDraftWords(page, drafts)
  const answers = changes.filter((change) =>
    drafts.some((draft) => draft.ref === change.ref),
  )
  const terms = getTerms([
    ...(originals ?? []).map((word) => word.text),
    ...answers.map((change) => change.edits?.answer ?? ''),
  ])

  function dismissSelected() {
    const dismissed = drafts.filter(({ ref }) => selected.includes(ref))

    onChange([
      ...changes.filter(({ ref }) => !selected.includes(ref)),
      ...dismissed.map(({ ref }) => ({ ref, edits: null })),
    ])
    setSelected([])
    later.current?.focus()
  }

  return (
    <>
      {drafts.map(({ ref, kind }) => {
        const [, aayah, word] = ref.split(':')
        const saved =
          answers.find((item) => item.ref === ref)?.edits ?? undefined
        const question = `ما الكلمة رقم ${word} في الآية ${aayah}؟`
        const language = saved ? undefined : 'ar'
        const prompt = originals
          ? (saved?.question ?? question)
          : `Word ${word} · Aayah ${aayah}`

        return (
          <div
            key={ref}
            className="border-0 border-t border-solid border-book-rule py-1"
          >
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="m-0 size-5 accent-book-ink"
                checked={selected.includes(ref)}
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? [...selected, ref]
                      : selected.filter((item) => item !== ref),
                  )
                }
              />

              <strong>
                {ref} · {kind}
              </strong>
            </label>

            <p
              lang={originals ? language : 'en'}
              dir="auto"
              className="my-2 wrap-anywhere font-serif text-2xl leading-loose"
            >
              {coverWords(prompt, terms)}
            </p>

            <div className="flex flex-wrap items-center justify-end gap-x-3">
              <span className="me-auto text-sm text-book-muted">
                Missing word
              </span>

              {['Preview', 'Edit'].map((action) => (
                <DialogRoot
                  key={action}
                  onOpenChange={(open) => {
                    if (!open && isError) void refetch()
                  }}
                >
                  <DialogTrigger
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
                        .map((item) => item.edits?.answer ?? '')}
                      onKeep={(edits) =>
                        onChange([
                          ...changes.filter((item) => item.ref !== ref),
                          { ref, edits },
                        ])
                      }
                    />
                  </DialogContent>
                </DialogRoot>
              ))}
            </div>
          </div>
        )
      })}

      {!drafts.length && <p role="status">All drafts dismissed.</p>}

      <div className="flex flex-wrap justify-between border-0 border-t border-solid border-book-rule">
        <DialogClose ref={later} className={backButton}>
          Review later
        </DialogClose>

        {drafts.length > 0 && (
          <button
            type="button"
            disabled={!selected.length}
            className={`${backButton} disabled:cursor-default disabled:text-book-muted`}
            onClick={dismissSelected}
          >
            Dismiss selected
          </button>
        )}
      </div>
    </>
  )
}
