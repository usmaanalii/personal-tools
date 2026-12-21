import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Input,
} from '@scratch-pages/ui'
import { useId, useState } from 'react'
import { pageCount, validPage } from '../src/features/mushaf/mushaf-page'

export function PageJump({
  page,
  onJump,
}: {
  readonly page: number
  readonly onJump: (page: number) => void
}) {
  const [open, setOpen] = useState(false)
  const inputId = useId()

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="compact"
          className="min-h-11 tabular-nums"
          aria-label={`Page ${page} of ${pageCount}`}
        >
          Page {page}
        </Button>
      </DialogTrigger>
      <DialogContent className="p-4">
        <DialogTitle>Go to page</DialogTitle>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const nextPage = Number(
              new FormData(event.currentTarget).get('page'),
            )

            if (!validPage(nextPage)) return

            onJump(nextPage)
            setOpen(false)
          }}
        >
          <label htmlFor={inputId}>Page number</label>
          <Input
            id={inputId}
            name="page"
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            required
            defaultValue={page}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit">Go</Button>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  )
}
