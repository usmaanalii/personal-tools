import {
  Button,
  DialogRoot,
  DialogTrigger,
  DialogTitle,
  DialogContent,
  DialogClose,
  Icon,
  IconButton,
  Input,
} from '@scratch-pages/ui'
import { useRef, useState, type RefObject } from 'react'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '@prototype/src/features/mushaf/reading-menu-links'
import { studyPath } from '@prototype/src/features/study/study-question-client'
import { usePageKeys } from '@prototype/src/features/mushaf/use-page-keys'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import {
  defaultQulEdition,
  type MushafSource,
} from '@prototype/src/features/mushaf/mushaf-source'
import { getPassagePages } from '@prototype/src/features/study/study-mushaf-location'
import type { StudyPassage } from '@prototype/src/features/study/study-passages'
import { StudySimilarPassages } from '../study-similar-passages'
import { PrototypePageMenu } from '@prototype/src/app/prototype-layout'
import { PrototypeLogo } from '@prototype/src/app/prototype-logo'
import { ReadingPage } from '@prototype/src/features/mushaf/reading-page'
import {
  pageCount,
  type MushafPageProps,
} from '@prototype/src/features/mushaf/mushaf-page'

export function StudyPage({
  tools,
  onPageChange,
  ...page
}: MushafPageProps & {
  readonly reading: ReadingControls
  readonly tools?: {
    readonly notes: RefObject<HTMLHeadingElement | null>
    readonly mistakes: RefObject<HTMLHeadingElement | null>
  }
  readonly onPageChange: (number: number) => void
}) {
  const [controlsOpen, setControlsOpen] = useState(true)
  const [jumpOpen, setJumpOpen] = useState(false)
  const { number } = page
  const lastPage = page.source?.pageCount ?? pageCount
  const destination = useRef<HTMLElement | null>(null)

  function changePage(nextPage: number | undefined) {
    if (!nextPage || nextPage === number) return

    const url = new URL(window.location.href)
    url.searchParams.set('page', String(nextPage))
    window.history.replaceState(window.history.state, '', url)
    onPageChange(nextPage)
  }

  usePageKeys(number, lastPage, changePage)

  return (
    <div className="relative mx-auto flex h-dvh w-full flex-col overflow-hidden pb-[calc(3.25rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] [&>div]:pt-0 [&_.mushaf-sheet>span[aria-hidden=true]]:hidden [&>div]:[container-type:size] landscape:[&_.mushaf-sheet]:max-w-(--mushaf-width-limit)">
      <ReadingPage
        {...page}
        onPageSwipe={changePage}
        controlsOpen={controlsOpen}
        setControlsOpen={setControlsOpen}
      />

      {controlsOpen && (
        <nav
          aria-label="Page navigation"
          className="absolute inset-x-0 bottom-[env(safe-area-inset-bottom)] mx-auto grid max-w-xl grid-cols-[1fr_auto_1fr] items-center px-2 py-1 text-ui-primary [&_button]:focus-visible:-outline-offset-3"
        >
          <PageSearch
            edition={page.source?.edition ?? defaultQulEdition}
            onSelect={changePage}
          />

          <div className="flex items-center gap-2">
            <IconButton
              icon="previous"
              className="text-inherit!"
              label="Next page"
              disabled={number === lastPage}
              onClick={() => changePage(number + 1)}
            />

            <DialogRoot open={jumpOpen} onOpenChange={setJumpOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-11 min-w-11 p-1! font-serif! text-xl! text-inherit! tabular-nums"
                  aria-label={`Page ${number}, jump to page`}
                >
                  {number}
                </Button>
              </DialogTrigger>

              <DialogContent className="p-4">
                <DialogTitle>Go to page</DialogTitle>

                <form
                  className="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault()
                    changePage(
                      Number(new FormData(event.currentTarget).get('page')),
                    )
                    setJumpOpen(false)
                  }}
                >
                  <label htmlFor="study-page-number" className="grid gap-1">
                    Page number
                    <Input
                      id="study-page-number"
                      name="page"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={lastPage}
                      defaultValue={number}
                      required
                    />
                  </label>

                  <div className="flex justify-end gap-2">
                    <DialogClose asChild>
                      <Button variant="ghost">Cancel</Button>
                    </DialogClose>

                    <Button type="submit">Go</Button>
                  </div>
                </form>
              </DialogContent>
            </DialogRoot>

            <IconButton
              icon="next"
              className="text-inherit!"
              label="Previous page"
              disabled={number === 1}
              onClick={() => changePage(number - 1)}
            />
          </div>

          <div className="flex items-center justify-self-end [&>button>span]:hidden">
            <h1 className="m-0 flex">
              <PrototypeLogo name="library" className="size-6" />

              <span className="sr-only">Quran Questions & Recall</span>
            </h1>

            <PrototypePageMenu
              title="Study"
              onCloseAutoFocus={(event) => {
                const target = destination.current
                destination.current = null

                if (!target) return

                event.preventDefault()
                target.focus()
              }}
            >
              <ReadingMenuLinks
                reading={page.reading}
                menuLinks={
                  <>
                    <DialogClose asChild>
                      <Button
                        variant="ghost"
                        icon="read"
                        className="justify-start! px-2! text-ui-primary!"
                      >
                        Return to page {number}
                      </Button>
                    </DialogClose>

                    {tools && (
                      <section
                        aria-label="Study tools"
                        className="grid gap-2 font-serif text-lg [&_button]:justify-start [&_button]:border-t [&_button]:border-solid [&_button]:border-ui-border [&_button]:rounded-none [&_button]:px-2 [&_button]:font-serif [&_button]:font-semibold [&_button]:text-inherit [&_svg]:text-ui-primary"
                      >
                        <DialogClose asChild>
                          <Button
                            variant="ghost"
                            icon="edit"
                            onClick={() => {
                              destination.current = tools.notes.current
                            }}
                          >
                            Page notes
                          </Button>
                        </DialogClose>

                        <a
                          className="flex min-h-11 items-center gap-2"
                          href={`${studyPath}?view=library&page=${number}`}
                        >
                          <Icon name="library" />
                          Library
                        </a>

                        <a
                          className="flex min-h-11 items-center gap-2"
                          href={`${studyPath}?view=recall&page=${number}`}
                        >
                          <Icon name="history" />
                          Recall
                        </a>

                        <DialogClose asChild>
                          <Button
                            variant="ghost"
                            icon="alert"
                            onClick={() => {
                              destination.current = tools.mistakes.current
                            }}
                          >
                            Mistake history
                          </Button>
                        </DialogClose>
                      </section>
                    )}
                  </>
                }
              />
            </PrototypePageMenu>
          </div>
        </nav>
      )}
    </div>
  )
}

function PageSearch({
  edition,
  onSelect,
}: {
  readonly edition: MushafSource['edition']
  readonly onSelect: (page: number) => void
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef<AbortController>(null)

  async function openPassage(passage: StudyPassage) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setFailed(false)

    try {
      const [number] = await getPassagePages(
        createEditionSource(edition),
        passage,
        controller.signal,
      )
      controller.signal.throwIfAborted()

      if (!number) throw new Error('Missing passage')

      onSelect(number)
      setOpen(false)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    }
  }

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => {
        pending.current?.abort()
        setFailed(false)
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <IconButton icon="search" label="Search" className="text-inherit!" />
      </DialogTrigger>

      <DialogContent className="p-4">
        <div className="flex items-center justify-between">
          <DialogTitle>Search</DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close search" />
          </DialogClose>
        </div>

        <StudySimilarPassages
          compared={[]}
          action="open"
          onSelect={openPassage}
        />

        {failed && <p role="alert">Could not open the passage. Try again.</p>}
      </DialogContent>
    </DialogRoot>
  )
}
