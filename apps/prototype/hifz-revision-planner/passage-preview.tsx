import { useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  useReadingControls,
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
import { containsWord, type AayahRange } from './enrolment'
import { getAssignedPassage } from './practice-passages'
import { backButton } from './recitation-styles'
import type { CurrentMark } from './practice'

type PreviewProps = {
  readonly page?: number
  readonly children?: React.ReactNode
  readonly range: AayahRange
  readonly marks?: readonly CurrentMark[]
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

      <DialogContent className="flex h-fit flex-col bg-book-paper! text-book-ink!">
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
  const reading = useReadingControls('Hifz Revision Planner')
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
  const refs = ready
    ? getReferencedWords(loaded)
        .map(({ ref }) => ref)
        .filter((ref) => containsWord(range, ref))
    : []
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
      <div className="flex items-center justify-between gap-1 bg-book-paper p-2 text-book-ink">
        <div>
          <DialogTitle className="m-0 wrap-anywhere font-book-slab text-lg">
            {getAssignedPassage(range)}
          </DialogTitle>

          <span className="text-sm" role="status">
            {editionLabels[edition]}

            {page && ` · Page ${page}`}
          </span>
        </div>

        {pages && pages.length > 1 && (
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
          data-practice={Boolean(children)}
          key={page}
          className={
            adaptive
              ? 'book-preview min-h-0 overflow-x-hidden overflow-y-auto'
              : 'book-preview flex justify-center [--mushaf-available-height:calc(90dvh-5rem)] data-[practice=true]:[--mushaf-available-height:max(19rem,calc(90dvh-12rem))] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)'
          }
        >
          <MushafPage
            reading={reading}
            renderAdaptiveWord={(ref, text) => {
              if (!containsWord(range, ref))
                return <span className="sr-only">{text}</span>

              const mark = marks.find((item) => item.ref === ref)

              if (!mark)
                return (
                  <span className="block h-full rounded-sm bg-book-mark/10">
                    <span className="sr-only">{text}</span>
                  </span>
                )

              return (
                <mark
                  className="block h-full rounded-sm bg-book-mark/10!"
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
            highlightedWords={refs}
            recoveryActions={<p>Use the reference above or retry the page.</p>}
          />
        </div>
      )}

      {children && <div className="grid gap-2 p-3">{children}</div>}
    </>
  )
}
