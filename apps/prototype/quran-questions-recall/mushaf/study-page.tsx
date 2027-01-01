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
import { useMemo, useRef, useState, type RefObject } from 'react'
import { createQulSource } from '@prototype/src/features/mushaf/mushaf-pages'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '@prototype/src/features/mushaf/reading-menu-links'
import {
  studyPath,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { usePageKeys } from '@prototype/src/features/mushaf/use-page-keys'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import {
  defaultQulEdition,
  type MushafSource,
} from '@prototype/src/features/mushaf/mushaf-source'
import { getPassagePages } from '@prototype/src/features/study/study-mushaf-location'
import type { StudyPassage } from '@prototype/src/features/study/study-passages'
import { StudySimilarPassages } from '../study-similar-passages'
import { WordActions } from './word-actions'
import type { Rate } from './protected-page'
import { PrototypePageMenu } from '@prototype/src/app/prototype-layout'
import { PrototypeLogo } from '@prototype/src/app/prototype-logo'
import { ReadingPage } from '@prototype/src/features/mushaf/reading-page'
import {
  pageCount,
  type MushafPageProps,
  type MushafWordActivation,
} from '@prototype/src/features/mushaf/mushaf-page'

export type StudyTool = 'Page notes' | 'Mistake history' | 'Compare and recall'

export function StudyPage({
  tools,
  questions,
  capturing,
  onPageChange,
  ...page
}: MushafPageProps & {
  readonly reading: ReadingControls
  readonly capturing?: boolean
  readonly questions?: readonly StudyQuestion[] | undefined
  readonly tools?: {
    readonly flagCount?: number | undefined
    readonly menu: RefObject<HTMLDivElement | null>
    readonly recordMistake: (word: MushafWordActivation) => void
    readonly onRate: Rate
    readonly onToolChange: (tool: StudyTool | undefined) => void
  }
  readonly onPageChange: (number: number) => void
}) {
  const [controlsOpen, setControlsOpen] = useState(true)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [word, selectWord] = useState<MushafWordActivation>()
  const { number } = page
  const edition = page.source?.edition ?? defaultQulEdition
  const source = useMemo(
    () =>
      page.assetBaseUrl
        ? createQulSource(page.assetBaseUrl)
        : createEditionSource(edition),
    [edition, page.assetBaseUrl],
  )
  const lastPage = page.source?.pageCount ?? pageCount
  const destination = useRef<StudyTool>(null)

  function changePage(nextPage: number | undefined) {
    if (!nextPage || nextPage === number) return

    const url = new URL(window.location.href)
    url.searchParams.set('page', String(nextPage))
    window.history.replaceState(window.history.state, '', url)
    selectWord(undefined)
    onPageChange(nextPage)
  }

  usePageKeys(number, lastPage, changePage)

  function select(word: MushafWordActivation) {
    tools?.onToolChange(undefined)
    selectWord(word)
  }

  return (
    <div className="relative mx-auto flex h-dvh w-full flex-col overflow-hidden pb-[calc(3.25rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] [&>div]:pt-0 [&_.mushaf-sheet>span[aria-hidden=true]]:hidden [&>div]:[container-type:size] landscape:[&_.mushaf-sheet]:max-w-(--mushaf-width-limit) [&_section[lang=ar]_button[aria-pressed=true]]:mix-blend-multiply [&_section[lang=ar]_button[aria-pressed=true]]:bg-orange-200/60! [&_section[lang=ar]_button[aria-pressed=true]]:text-ui-foreground! [&_section[lang=ar]_button[aria-pressed=true]]:inset-shadow-[0_-2px_var(--theme-primary)]">
      <ReadingPage
        {...page}
        source={page.source ?? source}
        highlightedWords={word ? [word.ref] : page.highlightedWords}
        onWordActivate={capturing ? page.onWordActivate : select}
        onPageSwipe={changePage}
        controlsOpen={controlsOpen}
        setControlsOpen={setControlsOpen}
      />

      {word && (
        <WordActions
          key={word.ref}
          word={word}
          questions={questions}
          recordMistake={tools?.recordMistake}
          reading={page.reading}
          onRate={tools?.onRate}
          source={source}
          onAsk={page.onWordActivate}
          onClose={() => {
            selectWord(undefined)
            word.trigger.focus({ preventScroll: true })
          }}
        />
      )}

      {controlsOpen && !word && (
        <nav
          aria-label="Page navigation"
          className="absolute inset-x-0 bottom-[env(safe-area-inset-bottom)] mx-auto grid max-w-xl grid-cols-[1fr_auto_1fr] items-center px-2 py-1 text-ui-primary [&_button]:focus-visible:-outline-offset-3"
        >
          <PageSearch edition={edition} onSelect={changePage} />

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

          <div
            ref={tools?.menu}
            className="flex items-center justify-self-end [&>button>span]:hidden"
          >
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
                tools?.onToolChange(target)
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
                              destination.current = 'Page notes'
                            }}
                          >
                            Page notes
                          </Button>
                        </DialogClose>

                        <DialogClose asChild>
                          <Button
                            variant="ghost"
                            icon="read"
                            onClick={() => {
                              destination.current = 'Compare and recall'
                            }}
                          >
                            Compare and recall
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

                        {tools.flagCount !== undefined && (
                          <a
                            className="flex min-h-11 items-center gap-2"
                            href={`${studyPath}?view=flags&page=${number}`}
                          >
                            <Icon name="bookmark" />
                            Saved flags ({tools.flagCount})
                          </a>
                        )}

                        <DialogClose asChild>
                          <Button
                            variant="ghost"
                            icon="alert"
                            onClick={() => {
                              destination.current = 'Mistake history'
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
