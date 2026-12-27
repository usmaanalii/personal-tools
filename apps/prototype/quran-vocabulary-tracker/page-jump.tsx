import { vocabularyTypeClassName } from './vocabulary-type'
import {
  Button,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Input,
} from '@scratch-pages/ui'
import { useId, useRef, useState } from 'react'
import { ReaderAlert } from './reader-alert'
import { pageCount, validPage } from '../src/features/mushaf/mushaf-page'

export function PageJump({
  page,
  onJump,
}: {
  readonly page: number
  readonly onJump: (page: number) => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="compact"
          className="min-h-11 tabular-nums"
          aria-label={`Page ${page} / ${pageCount}`}
        >
          <span aria-hidden="true">
            <strong>{page}</strong> / {pageCount}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent className={`${vocabularyTypeClassName} p-4`}>
        <DialogTitle>Go to page</DialogTitle>

        <PageNumberForm
          page={page}
          onCancel={() => setOpen(false)}
          onJump={(page) => {
            onJump(page)
            setOpen(false)
          }}
        />
      </DialogContent>
    </DialogRoot>
  )
}

export function PageNumberForm({
  page,
  onJump,
  onCancel,
}: {
  readonly page: number
  readonly onJump: (page: number) => void
  readonly onCancel: () => void
}) {
  const inputId = useId()
  const rangeId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [invalid, setInvalid] = useState(false)

  return (
    <form
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const nextPage = Number(new FormData(event.currentTarget).get('page'))

        if (!validPage(nextPage)) {
          setInvalid(true)
          input.current?.focus()
          return
        }

        onJump(nextPage)
      }}
    >
      <label htmlFor={inputId}>Page number</label>

      <Input
        ref={input}
        id={inputId}
        aria-describedby={rangeId}
        aria-invalid={invalid || undefined}
        onChange={() => setInvalid(false)}
        name="page"
        type="number"
        inputMode="numeric"
        min={1}
        max={pageCount}
        required
        defaultValue={page}
      />

      {invalid ? (
        <ReaderAlert id={rangeId}>
          Enter a page number from 1 to {pageCount}.
        </ReaderAlert>
      ) : (
        <p id={rangeId} className="m-0 text-sm text-ui-muted">
          Pages 1–{pageCount}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button icon="close" size="compact" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>

        <Button type="submit">Go</Button>
      </div>
    </form>
  )
}
