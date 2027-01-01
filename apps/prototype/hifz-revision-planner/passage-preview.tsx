import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { useReadingEdition } from '../src/app/reading-settings'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  MushafPage,
  type MushafAyahActivation,
} from '../src/features/mushaf/mushaf-page'
import {
  ReadingSheet,
  type ReadingControls,
} from '../src/features/mushaf/reading-controls'
import {
  editionLabels,
  type MushafPageAssets,
} from '../src/features/mushaf/mushaf-source'
import {
  getRangePages,
  getReferencedWords,
  getAayahReference,
} from '../src/features/study/study-mushaf-location'
import { containsWord, type AayahRange, type BookPage } from './enrolment'
import { getAssignedPassage } from './practice-passages'
import { PreviewAayah } from './preview-aayah'
import { backButton } from './recitation-styles'
import type { CurrentMark } from './practice'

export const PreviewReading = createContext<ReadingControls | undefined>(
  undefined,
)

function usePreviewReading() {
  const reading = useContext(PreviewReading)

  if (!reading)
    throw new Error('A passage preview needs the planner reading settings')

  return reading
}

type PreviewProps = {
  readonly page?: number
  readonly children?: React.ReactNode
  readonly range: AayahRange
  readonly marks?: readonly CurrentMark[]
}

export function PagePreview({ record }: { readonly record: BookPage }) {
  const marks = record.completions
    .filter((read) => read.marks?.length)
    .sort((a, b) => b.completed_date.localeCompare(a.completed_date))
    .flatMap((read) => read.marks ?? [])

  return <PassagePreview range={record} page={record.page} marks={marks} />
}

export function PassagePreview({
  range,
  page,
  marks = [],
  children,
}: PreviewProps) {
  const passage = getAssignedPassage(range)

  return (
    <DialogRoot>
      <DialogTrigger
        type="button"
        className={
          page
            ? 'min-h-11 min-w-11 cursor-pointer border-0 bg-transparent p-0 font-book-slab text-base font-bold text-book-mark underline underline-offset-4 hover:bg-book-wash'
            : backButton
        }
        aria-label={
          page
            ? `Preview page ${page}, ${passage}`
            : `Preview passage ${passage}`
        }
      >
        {page ? (
          `Page ${page}`
        ) : (
          <>
            <Icon name="read" /> Preview passage
          </>
        )}
      </DialogTrigger>

      <DialogContent
        overlayClassName="bg-book-ink/70!"
        className="book-panel @container flex h-fit max-h-[calc(100dvh-0.75rem)]! w-[min(calc(100%-0.75rem),44rem)]! flex-col"
      >
        <PreviewPages range={range} marks={marks}>
          {children}
        </PreviewPages>
      </DialogContent>
    </DialogRoot>
  )
}

function paintPassage(
  sheet: HTMLElement,
  words: ReturnType<typeof getReferencedWords>,
  marks: readonly CurrentMark[],
) {
  const highlighted = '[data-highlighted="true"]'
  const lines = sheet.querySelectorAll<HTMLElement>('[data-centered]')

  for (const line of lines) {
    const selected = line.querySelectorAll<HTMLElement>(highlighted)
    const first = selected[0]
    const last = selected[selected.length - 1]

    if (!first || !last) {
      line.style.removeProperty('background-image')
      continue
    }

    const edge = last.nextElementSibling
    const end = edge && !edge.hasAttribute('data-highlighted') ? edge : last
    const bounds = line.getBoundingClientRect()
    const left = end.getBoundingClientRect().left - bounds.left
    const right = first.getBoundingClientRect().right - bounds.left
    line.style.backgroundImage = `linear-gradient(to right,transparent ${left}px,var(--color-book-wash) ${left}px ${right}px,transparent ${right}px)`
  }

  sheet
    .querySelectorAll<HTMLElement>('[data-highlighted]')
    .forEach((element, index) => {
      const mark = marks.find((item) => item.ref === words[index]?.ref)
      element.setAttribute('data-mistake', mark?.kind ?? '')
    })
}

function PreviewPages({ range, marks = [], children }: PreviewProps) {
  const reading = usePreviewReading()
  const adaptive = reading.layout === 'adaptive'
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const client = useAccountQueryClient()
  const [selectedPage, setSelectedPage] = useState<number>()
  const [marker, setMarker] = useState<MushafAyahActivation>()
  const first = range.first_aayah.join(':')
  const last = range.last_aayah.join(':')
  const { data: pages, isError } = useQuery(
    {
      queryKey: ['preview', source.id, first, last],
      queryFn: ({ signal }) =>
        getRangePages(source, range.first_aayah, range.last_aayah, signal),
    },
    client,
  )
  const page = selectedPage ?? pages?.[0]
  const [loaded, setLoaded] = useState<MushafPageAssets>()
  const ready = loaded && loaded.number === page
  const words = ready ? getReferencedWords(loaded) : []
  const refs = words
    .map(({ ref }) => ref)
    .filter((ref) => containsWord(range, ref))
  const fullPage = refs.length === words.length
  const unsupported =
    ready &&
    pages?.includes(page) &&
    (!refs.length ||
      (page === pages[0] &&
        !refs.some((ref) => getAayahReference(ref) === first)) ||
      (page === pages.at(-1) &&
        !refs.some((ref) => getAayahReference(ref) === last)))
  const unavailable = isError || unsupported
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = sheet.current

    if (adaptive || !element || !ready || unavailable) return

    const words = getReferencedWords(loaded)
    const paint = () => paintPassage(element, words, marks)
    paint()

    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(paint)
    observer.observe(element)

    return () => observer.disconnect()
  }, [adaptive, loaded, ready, unavailable, marks])

  return (
    <>
      <div className="flex items-center gap-1 bg-book-paper px-3 py-1 text-book-ink">
        <DialogTitle className="m-0 min-w-0 flex-1 wrap-anywhere font-book-slab text-lg">
          {getAssignedPassage(range)}
        </DialogTitle>

        {page && (
          <>
            <IconButton
              icon="previous"
              label="Next page"
              disabled={page === source.pageCount}
              onClick={() => setSelectedPage(page + 1)}
            />

            <IconButton
              icon="next"
              label="Previous page"
              disabled={page === 1}
              onClick={() => setSelectedPage(page - 1)}
            />
          </>
        )}

        {page && !unavailable && (
          <ReadingSheet controls={reading} page={page} />
        )}

        <DialogClose asChild>
          <IconButton icon="close" label="Close preview" />
        </DialogClose>
      </div>

      {unavailable && (
        <p className="p-3" role="alert">
          Couldn’t locate this passage in {editionLabels[edition]}. Use the
          reference above.
        </p>
      )}

      {!unavailable && page && (
        <div
          ref={sheet}
          key={page}
          className={
            adaptive
              ? 'book-preview min-h-0 overflow-x-hidden overflow-y-auto'
              : 'book-preview flex h-[min(183cqi,100dvh)] min-h-0 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit) [&>[data-layout=ordinary]>section]:pt-[3.5cqi] [&>[data-layout=ordinary]>.mushaf-page-number]:bottom-[4cqi]'
          }
        >
          <MushafPage
            reading={reading}
            renderAdaptiveWord={(ref, text) => {
              if (!containsWord(range, ref))
                return <span className="sr-only">{text}</span>

              const mark = marks.find((item) => item.ref === ref)

              if (!mark) return <span className="sr-only">{text}</span>

              return (
                <mark
                  className={
                    fullPage
                      ? 'block h-full rounded-sm bg-book-mark/10!'
                      : 'block h-full'
                  }
                  data-highlighted="true"
                  data-mistake={mark.kind}
                >
                  <span className="sr-only">
                    <span lang="en">{mark.kind} </span>

                    {text}
                  </span>
                </mark>
              )
            }}
            number={page}
            source={source}
            onAyahActivate={setMarker}
            onPageSwipe={(destination) => {
              if (destination !== undefined) setSelectedPage(destination)
            }}
            onPageReady={setLoaded}
            highlightedWords={fullPage ? [] : refs}
            recoveryActions={<p>Use the reference above or retry the page.</p>}
          />
        </div>
      )}

      {children && <div className="grid gap-2 p-3">{children}</div>}

      {marker && (
        <PreviewAayah
          marker={marker}
          text={words
            .filter(({ ref }) => getAayahReference(ref) === marker.ayah)
            .map(({ text }) => text)
            .join(' ')}
          sources={reading.defaults.sources}
          onClose={() => setMarker(undefined)}
        />
      )}
    </>
  )
}
