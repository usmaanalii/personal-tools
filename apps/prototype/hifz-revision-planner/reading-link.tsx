import { createContext, useContext, useState, type ReactNode } from 'react'
import type { PracticeSave } from './practice-log'
import {
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  DialogContent,
  DialogClose,
  IconButton,
  Icon,
} from '@scratch-pages/ui'
import { formatBookDate } from './book-date'
import {
  type BookPage,
  type Reading,
  type Correction,
  describePage,
} from './enrolment'
import { mistakeLabel } from './practice'
import { readingTime } from './reading-insights'
import { AayahRows } from './passage-history'
import { ReadingForm } from './reading-form'
import { backButton, primaryButton } from './recitation-styles'

export const ReadingActions = createContext<{
  savePractice: PracticeSave['mutateAsync']
  edit: EditReading
  start: (page: BookPage, date: string) => void
} | null>(null)

export function dueLabel(read: Reading) {
  return read.scheduled_date !== read.completed_date
    ? `Due ${formatBookDate(read.scheduled_date)}`
    : ''
}

export function ReadingLink({
  page,
  read,
  children,
  editing = false,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly children: ReactNode
  readonly editing?: boolean
}) {
  const actions = useContext(ReadingActions)
  const when = [formatBookDate(read.completed_date), readingTime(read)]
    .filter(Boolean)
    .join(' ')
  if (!actions) return null
  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <button
          type="button"
          className={
            editing
              ? `${backButton} mt-0! min-w-11 justify-center font-bold`
              : `${backButton} mt-0! w-full justify-between py-2 text-start text-sm! text-book-ink! [&>svg:last-child]:text-book-mark`
          }
        >
          {children}

          {!editing && <Icon name="next" />}
        </button>
      </DialogTrigger>

      <DialogContent className="book-dialog bg-book-paper! text-book-ink! px-3 pb-3">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
          <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
            {describePage(page)}
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close reading" />
          </DialogClose>
        </header>

        <p className="mt-0 text-book-muted">
          {[when, dueLabel(read), mistakeLabel(read.mistakes)]
            .filter(Boolean)
            .join(' · ')}
        </p>

        <CorrectionForm
          page={page}
          read={read}
          edit={actions.edit}
          editing={editing}
          showMarks
        />
      </DialogContent>
    </DialogRoot>
  )
}

export type EditReading = (
  page: BookPage,
  read: Reading,
  changes: Partial<Correction>,
) => Promise<void>

export function CorrectionForm({
  page,
  read,
  edit,
  editing = false,
  showMarks = false,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly edit: EditReading
  readonly editing?: boolean
  readonly showMarks?: boolean
}) {
  const [state, setState] = useState<'idle' | 'editing' | 'pending' | 'error'>(
    editing ? 'editing' : 'idle',
  )
  const pending = state === 'pending'
  if (state === 'idle')
    return (
      <>
        {showMarks && <AayahRows page={page} marks={read.marks ?? []} />}

        <button
          type="button"
          className={backButton}
          onClick={() => setState('editing')}
        >
          Edit reading
        </button>
      </>
    )
  return (
    <div className="w-full border-0 border-t border-solid border-book-rule pt-2">
      <ReadingForm
        initial={read}
        scheduled={read.scheduled_date}
        label={`Edit ${describePage(page)}`}
        record={page}
        disabled={pending}
        onComplete={async (_, changes) => {
          setState('pending')
          try {
            await edit(page, read, changes)
            setState('idle')
          } catch {
            setState('error')
          }
        }}
        submit={
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        }
      >
        <button
          type="button"
          className={backButton}
          disabled={pending}
          onClick={() => setState('idle')}
        >
          Cancel edit
        </button>

        {state === 'error' && (
          <p role="alert">
            Couldn’t confirm this change. Check your connection and try again.
          </p>
        )}
      </ReadingForm>
    </div>
  )
}
