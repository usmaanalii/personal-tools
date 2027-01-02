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
import {
  containsWord,
  type AayahRange,
  type BookPage,
  type Reading,
} from './enrolment'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  getAssignedPassage,
  getPageAttempts,
  getAttemptRange,
  groupAttempts,
} from './practice-passages'
import { backButton, primaryButton } from './recitation-styles'
import { PassagePractice, type PracticeEntry } from './passage-practice'
import { getMarkedRange } from './practice-range'
import { PreviewAayah } from './preview-aayah'
import { PagePassages } from './page-passages'
import { ReadingLink } from './reading-link'
import { mistakeLabel, type CurrentMark } from './practice'
import { formatBookDate } from './book-date'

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
  readonly read?: Reading | undefined
  readonly start?: PracticeEntry | undefined
  readonly record?: BookPage | undefined
  readonly page?: number | undefined
  readonly compactCount?: number
  readonly dayLabel?: string | undefined
  readonly children?: React.ReactNode
  readonly range: AayahRange
  readonly practiceMarks?: readonly CurrentMark[] | undefined
}

export function ReadingPractice({
  record,
  marks,
}: {
  readonly record: BookPage
  readonly marks: readonly CurrentMark[]
}) {
  const [selection, setSelection] = useState<AayahRange>()
  const suggested = getMarkedRange(
    marks.filter(({ ref }) => containsWord(record, ref)),
  )
  const range = selection ?? suggested ?? record

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <PassagePreview
        record={record}
        range={record}
        practiceMarks={marks}
        start={{ view: 'setup', range, choose: setSelection }}
      />

      <PassagePreview
        record={record}
        range={record}
        practiceMarks={marks}
        start={{ view: 'range', range, choose: setSelection }}
      />
    </div>
  )
}

function getRecitationLabel(count: number) {
  return `Recited ${count} ${count === 1 ? 'time' : 'times'}`
}

export function PagePreview({
  record,
  read,
  dayLabel,
  practiceDate,
}: {
  readonly practiceDate?: string | undefined
  readonly record: BookPage
  readonly read?: Reading | undefined
  readonly dayLabel?: string
}) {
  const marks = read
    ? (read.marks ?? [])
    : record.completions
        .filter((read) => read.marks?.length)
        .sort((a, b) => b.completed_date.localeCompare(a.completed_date))
        .flatMap((read) => read.marks ?? [])

  const attempts = getPageAttempts(record)
  const count = attempts.length

  const preview = {
    read,
    record,
    range: record,
    page: record.page,
    practiceMarks: marks,
  }

  if (dayLabel) {
    const frequency = read
      ? (read.repeats?.length ?? 0)
      : attempts.filter((attempt) => attempt.recited_date === practiceDate)
          .length

    return (
      <PassagePreview {...preview} dayLabel={dayLabel} compactCount={frequency}>
        {read && (
          <ReadingLink page={record} read={read}>
            <span>
              {formatBookDate(read.completed_date, 'weekday')} ·{' '}
              {mistakeLabel(read.mistakes)}
            </span>

            <strong className="text-book-mark">Reading details</strong>
          </ReadingLink>
        )}
      </PassagePreview>
    )
  }

  return (
    <div className="inline-grid">
      <PassagePreview {...preview} />

      {count > 0 && (
        <details className="text-sm font-normal text-book-muted">
          <summary className="min-h-11 cursor-pointer leading-[2.75rem]">
            {getRecitationLabel(count)}
          </summary>

          {[...groupAttempts(attempts)].map(([label, items]) => (
            <div key={label}>
              {label} × {items.length}
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

export function PassagePreview({
  dayLabel,
  read,
  start,
  record,
  range,
  page,
  compactCount,
  practiceMarks,
  children,
}: PreviewProps) {
  const passage = getAssignedPassage(range)
  const frequency = compactCount ? ` ×${compactCount}` : ''

  function trigger() {
    if (compactCount !== undefined)
      return (
        <>
          <span className="underline underline-offset-4">{page}</span>

          {compactCount > 0 && (
            <small
              dir="ltr"
              className="font-sans text-sm font-medium text-book-muted"
            >
              {frequency}
            </small>
          )}
        </>
      )

    if (start?.view === 'setup') return 'Practise'

    if (start?.view === 'range')
      return (
        <>
          <Icon name="read" /> Preview {getAssignedPassage(start.range)}
        </>
      )
    if (page) return `Page ${page}`

    return (
      <>
        <Icon name="read" /> Preview passage {passage}
      </>
    )
  }

  function triggerStyle() {
    if (compactCount !== undefined)
      return 'flex min-h-14 min-w-11 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0 pt-1 font-book-slab text-base font-bold text-book-mark hover:bg-book-wash'

    if (start?.view === 'setup') return primaryButton

    if (start) return `${backButton} mt-0! text-sm! font-bold`

    if (page)
      return 'min-h-11 min-w-11 cursor-pointer border-0 bg-transparent p-0 font-book-slab text-base font-bold text-book-mark underline underline-offset-4 hover:bg-book-wash'

    return backButton
  }

  return (
    <DialogRoot>
      <DialogTrigger
        type="button"
        className={triggerStyle()}
        aria-label={
          page ? `Preview page ${page}${frequency}, ${passage}` : undefined
        }
        aria-description={
          compactCount ? getRecitationLabel(compactCount) : undefined
        }
      >
        {trigger()}
      </DialogTrigger>

      <DialogContent
        overlayClassName="bg-book-ink/70!"
        className="book-panel @container flex h-fit max-h-[calc(100dvh-0.75rem)]! w-[min(calc(100%-0.75rem),44rem)]! flex-col"
      >
        <PreviewPages
          dayLabel={dayLabel}
          read={read}
          page={page}
          start={start}
          range={range}
          record={record}
          practiceMarks={practiceMarks}
        >
          {children}
        </PreviewPages>
      </DialogContent>
    </DialogRoot>
  )
}

function paintLines(sheet: HTMLElement) {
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
}

function usePassageLines(
  adaptive: boolean,
  loaded: MushafPageAssets | undefined,
  highlights: React.ComponentProps<typeof MushafPage>['highlightedWords'],
  marks?: readonly CurrentMark[],
) {
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = sheet.current

    if (adaptive || !element || !loaded || !highlights) return

    if (marks) {
      const words = getReferencedWords(loaded)
      element
        .querySelectorAll<HTMLElement>('[data-highlighted]')
        .forEach((word, index) => {
          const mark = marks.find((item) => item.ref === words[index]?.ref)
          word.setAttribute('data-mistake', mark?.kind ?? '')
        })
    }

    const paint = () => paintLines(element)
    paint()

    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(paint)
    observer.observe(element)

    return () => observer.disconnect()
  }, [adaptive, loaded, highlights, marks])

  return sheet
}

function RangeSheet({
  className,
  ...props
}: React.ComponentProps<typeof MushafPage> & { readonly className: string }) {
  const [loaded, setLoaded] = useState<MushafPageAssets>()
  const sheet = usePassageLines(
    props.reading?.layout === 'adaptive',
    loaded,
    props.highlightedWords,
  )

  return (
    <div className={className} ref={sheet}>
      <MushafPage
        {...props}
        onPageReady={setLoaded}
        renderAdaptiveWord={(_ref, text) => (
          <span className="sr-only">{text}</span>
        )}
      />
    </div>
  )
}

function PreviewPages({
  dayLabel,
  read,
  page: pageNumber,
  start,
  range,
  record,
  practiceMarks,
  children,
}: PreviewProps) {
  const [practice, setPractice] = useState<
    'preview' | 'practice' | 'range' | 'finished'
  >(start ? 'practice' : 'preview')
  const practising = practice === 'practice' || practice === 'range'
  const [expanded, setExpanded] = useState(false)
  const marks = practiceMarks ?? []
  const [selection, setSelection] = useState<AayahRange>()
  const suggested = pageNumber
    ? getMarkedRange(marks.filter(({ ref }) => containsWord(range, ref)))
    : undefined
  const attempts = pageNumber && record ? getPageAttempts(record) : []
  const latest = [...attempts].sort(
    (a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at),
  )[0]
  const recent = latest && getAttemptRange(latest)
  const portion =
    selection ?? (read && suggested) ?? recent ?? suggested ?? range
  const label = getAssignedPassage(portion)
  const whole = label === getAssignedPassage(range)
  const marked =
    !!suggested && !whole && label === getAssignedPassage(suggested)
  const choice =
    'min-h-11 flex-1 cursor-pointer border-0 border-b-2 border-solid border-transparent bg-transparent px-1 text-sm font-semibold text-book-muted aria-pressed:border-book-mark aria-pressed:text-book-mark'

  function getEntry(): PracticeEntry | undefined {
    if (!pageNumber) return start

    return {
      view: practice === 'range' ? 'preview-range' : 'setup',
      range: portion,
      choose: setSelection,
    }
  }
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
  const highlightedRefs = refs.filter((ref) => containsWord(portion, ref))
  const fullPage = highlightedRefs.length === words.length
  const previewHasAssignment = ready && pages?.length === 1 && pages[0] === page
  const assignment = useQuery(
    {
      enabled: practising && !!pages && !previewHasAssignment,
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
    previewHasAssignment && page
      ? refs.map((ref) => ({ ref, number: page }))
      : assignment.data
  const unsupported =
    ready &&
    pages?.includes(page) &&
    (!refs.length ||
      (page === pages[0] &&
        !refs.some((ref) => getAayahReference(ref) === first)) ||
      (page === pages.at(-1) &&
        !refs.some((ref) => getAayahReference(ref) === last)))
  const unavailable = isError || unsupported
  const compact =
    pageNumber && record && !expanded && !practising && !unavailable
  const sheet = usePassageLines(
    adaptive,
    ready ? loaded : undefined,
    highlightedRefs,
    marks,
  )

  const pageStyle = adaptive
    ? 'book-preview min-h-0 overflow-x-hidden overflow-y-auto'
    : 'book-preview flex h-[min(183cqi,100dvh)] min-h-0 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit) [&>[data-layout=ordinary]>section]:pt-[3.5cqi] [&>[data-layout=ordinary]>.mushaf-page-number]:bottom-[4cqi]'

  return (
    <>
      {(!practising || !assigned || assignment.isError) && (
        <div className="flex shrink-0 flex-wrap items-center gap-1 bg-book-paper px-3 py-1 text-book-ink">
          <div className="min-w-0 flex-1 wrap-anywhere @max-[22rem]:basis-full">
            {expanded && (
              <button
                type="button"
                className="min-h-11 cursor-pointer border-0 bg-transparent font-bold text-book-mark"
                aria-label="Back to passages"
                onClick={() => {
                  setSelectedPage(undefined)
                  setExpanded(false)
                  setPractice('finished')
                }}
              >
                ‹ Back
              </button>
            )}

            <DialogTitle
              className={expanded ? 'sr-only' : 'm-0 font-book-slab text-lg'}
            >
              {!dayLabel && !compact ? (
                getAssignedPassage(range)
              ) : (
                <>
                  Page {pageNumber}{' '}
                  <bdi lang="ar">{surahNames[range.first_aayah[0] - 1]}</bdi>
                </>
              )}
            </DialogTitle>

            {compact && dayLabel && !read && (
              <small className="block text-book-muted">{dayLabel}</small>
            )}
          </div>

          {!pageNumber &&
            !practising &&
            ready &&
            !unavailable &&
            practiceMarks && (
              <button
                type="button"
                className="min-h-11 cursor-pointer border-0 bg-transparent px-1 font-book-slab text-sm font-bold text-book-mark hover:underline"
                aria-label="Practise passage"
                ref={practice === 'finished' ? focusPractice : undefined}
                onClick={() => setPractice('practice')}
              >
                Practise
              </button>
            )}

          {!compact && !practising && page && (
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

          {!compact && !practising && page && !unavailable && (
            <ReadingSheet controls={reading} page={page} />
          )}

          <DialogClose asChild>
            <IconButton icon="close" label="Close preview" />
          </DialogClose>
        </div>
      )}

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
          sourceReading={read}
          start={getEntry()}
          record={record}
          range={range}
          marks={marks}
          assigned={assigned}
          onFinish={() => setPractice('finished')}
        >
          {({ visible, pageNumber, highlighted, toggle }) => {
            if (!visible)
              return (
                <RangeSheet
                  className={pageStyle}
                  key={pageNumber}
                  number={pageNumber ?? page}
                  source={source}
                  reading={reading}
                  highlightedWords={highlighted}
                />
              )

            return (
              <div className={`${pageStyle} book-practice`} key={pageNumber}>
                <MushafPage
                  number={pageNumber ?? page}
                  source={source}
                  reading={reading}
                  recall={visible && { visible, hidePlaceholders: true }}
                  onWordActivate={toggle && (({ ref }) => toggle(ref))}
                  renderHighlightedWord={
                    toggle
                      ? undefined
                      : (_ref, _text, content) => (
                          <mark data-highlighted="true">{content}</mark>
                        )
                  }
                  highlightedWords={highlighted}
                />
              </div>
            )
          }}
        </PassagePractice>
      )}

      {!practising && children && (
        <div className="shrink-0 px-3">{children}</div>
      )}

      {compact && record && (
        <PagePassages
          record={record}
          attempts={attempts}
          recent={recent}
          suggested={suggested}
          portion={portion}
          choose={setSelection}
          preview={() => setExpanded(true)}
          practiceRef={practice === 'finished' ? focusPractice : undefined}
          practise={() => setPractice('practice')}
        />
      )}

      {!compact && !practising && !unavailable && page && (
        <div
          ref={sheet}
          key={page}
          className={pageStyle}
          data-page-preview={!!pageNumber && !adaptive}
        >
          <MushafPage
            reading={reading}
            renderAdaptiveWord={(ref, text) => {
              if (!containsWord(portion, ref))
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
            highlightedWords={fullPage ? [] : highlightedRefs}
            recoveryActions={<p>Use the reference above or retry the page.</p>}
          />
        </div>
      )}

      {!compact &&
        !practising &&
        pageNumber &&
        practiceMarks &&
        ready &&
        !unavailable && (
          <div className="grid shrink-0 gap-2 border-0 border-t border-solid border-book-rule bg-book-paper px-3 pb-3">
            <div className="flex">
              {suggested &&
                getAssignedPassage(suggested) !== getAssignedPassage(range) && (
                  <button
                    type="button"
                    className={choice}
                    aria-pressed={marked}
                    onClick={() => setSelection(suggested)}
                  >
                    Marked passage
                  </button>
                )}

              <button
                type="button"
                className={choice}
                aria-pressed={whole}
                onClick={() => setSelection(range)}
              >
                Whole page
              </button>

              <button
                type="button"
                className={choice}
                aria-pressed={!whole && !marked}
                onClick={() => setPractice('range')}
              >
                Custom range
              </button>
            </div>

            <button
              type="button"
              className={primaryButton}
              ref={practice === 'finished' ? focusPractice : undefined}
              onClick={() => setPractice('practice')}
            >
              Practise {label}
            </button>
          </div>
        )}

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

function focusPractice(button: HTMLButtonElement | null) {
  button?.focus()
}
