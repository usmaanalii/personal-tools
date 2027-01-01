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
import { MushafPage } from '../src/features/mushaf/mushaf-page'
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
import { backButton, primaryButton } from './recitation-styles'
import { PassagePractice } from './passage-practice'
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
  readonly practiceMarks?: readonly CurrentMark[] | undefined
}

export function PagePreview({ record }: { readonly record: BookPage }) {
  const marks = record.completions
    .filter((read) => read.marks?.length)
    .sort((a, b) => b.completed_date.localeCompare(a.completed_date))
    .flatMap((read) => read.marks ?? [])

  const hasMistakes =
    marks.length > 0 ||
    record.completions.some((read) => (read.mistakes ?? 0) > 0)

  return (
    <PassagePreview
      range={record}
      page={record.page}
      practiceMarks={hasMistakes ? marks : undefined}
    />
  )
}

export function PassagePreview({
  range,
  page,
  practiceMarks,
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
        className="book-panel flex h-fit flex-col"
      >
        <PreviewPages range={range} practiceMarks={practiceMarks}>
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

function PreviewPages({ range, practiceMarks, children }: PreviewProps) {
  const [practice, setPractice] = useState<'preview' | 'practice' | 'finished'>(
    'preview',
  )
  const practising = practice === 'practice'
  const marks = practiceMarks ?? []
  const reading = usePreviewReading()
  const adaptive = reading.layout === 'adaptive'
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const client = useAccountQueryClient()
  const [index, setIndex] = useState(0)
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
  const page = pages?.[index]
  const [loaded, setLoaded] = useState<MushafPageAssets>()
  const ready = loaded && loaded.number === page
  const words = ready ? getReferencedWords(loaded) : []
  const refs = words
    .map(({ ref }) => ref)
    .filter((ref) => containsWord(range, ref))
  const fullPage = refs.length === words.length
  const assignment = useQuery(
    {
      enabled: practising && !!pages && pages.length > 1,
      queryKey: ['practice-words', source.id, first, last],
      queryFn: async ({ signal }) => {
        if (!pages) throw new Error('Missing assignment')

        const sections = await Promise.all(
          pages.map(async (number) => {
            if (number === page && ready)
              return refs.map((ref) => ({ ref, number }))

            const tokens = await source.loadWords(number, { signal })
            const section = tokens.flatMap(({ ref }) =>
              ref && containsWord(range, ref) ? [{ ref, number }] : [],
            )

            if (!section.length) throw new Error('Missing passage words')

            return section
          }),
        )

        return sections.flat()
      },
    },
    client,
  )
  const assigned =
    pages?.length === 1 && page
      ? refs.map((ref) => ({ ref, number: page }))
      : assignment.data
  const unsupported =
    ready &&
    (!refs.length ||
      (index === 0 && !refs.some((ref) => getAayahReference(ref) === first)) ||
      (page === pages?.at(-1) &&
        !refs.some((ref) => getAayahReference(ref) === last)))
  const unavailable = isError || unsupported
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = sheet.current

    if (adaptive || !element || !ready || unavailable || practising) return

    const words = getReferencedWords(loaded)
    const paint = () => paintPassage(element, words, marks)
    paint()

    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(paint)
    observer.observe(element)

    return () => observer.disconnect()
  }, [adaptive, loaded, ready, unavailable, marks, practising])

  const pageStyle = adaptive
    ? 'book-preview min-h-0 overflow-x-hidden overflow-y-auto'
    : 'book-preview flex h-[90dvh] min-h-0 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)'

  return (
    <>
      <div className="flex items-center gap-1 bg-book-paper p-2 text-book-ink">
        <DialogTitle className="m-0 min-w-0 flex-1 wrap-anywhere font-book-slab text-lg">
          {getAssignedPassage(range)}
        </DialogTitle>

        {!practising && pages && pages.length > 1 && (
          <>
            <IconButton
              icon="previous"
              label="Next page"
              disabled={index === pages.length - 1}
              onClick={() => setIndex(index + 1)}
            />

            <IconButton
              icon="next"
              label="Previous page"
              disabled={!index}
              onClick={() => setIndex(index - 1)}
            />
          </>
        )}

        {!practising && page && !unavailable && (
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

      {practising && !assigned && !assignment.isError && (
        <p role="status">Loading passage…</p>
      )}

      {practising && assignment.isError && (
        <div role="alert" className="grid gap-2 p-3">
          Couldn’t load the whole passage.
          <button
            type="button"
            className={primaryButton}
            onClick={() => setPractice('finished')}
          >
            Back to preview
          </button>
        </div>
      )}

      {practising && page && assigned && !assignment.isError && (
        <PassagePractice
          range={range}
          marks={marks}
          words={assigned.map(({ ref }) => ref)}
          onFinish={() => setPractice('finished')}
        >
          {(concealed, position, highlighted) => (
            <div
              className={`${pageStyle} book-practice`}
              key={assigned[position]?.number}
            >
              <MushafPage
                number={assigned[position]?.number ?? page}
                source={source}
                reading={reading}
                concealedWords={concealed}
                highlightedWords={highlighted}
              />
            </div>
          )}
        </PassagePractice>
      )}

      {!practising && !unavailable && page && (
        <div ref={sheet} key={page} className={pageStyle}>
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
            onPageReady={setLoaded}
            highlightedWords={fullPage ? [] : refs}
            recoveryActions={<p>Use the reference above or retry the page.</p>}
          />
        </div>
      )}

      {!practising && ready && !unavailable && practiceMarks && (
        <div className="grid shrink-0 p-2">
          <button
            type="button"
            className={primaryButton}
            ref={practice === 'finished' ? focusPractice : undefined}
            onClick={() => setPractice('practice')}
          >
            Practise passage
          </button>
        </div>
      )}

      {!practising && children && (
        <div className="grid gap-2 p-3">{children}</div>
      )}
    </>
  )
}

function focusPractice(button: HTMLButtonElement | null) {
  button?.focus()
}
