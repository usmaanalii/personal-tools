import type { CSSProperties, KeyboardEvent } from 'react'
import { useEffect, useState } from 'react'
import { linePaddingCqi, wordGapCqi } from '../src/features/mushaf/mushaf-fit'
import {
  acquirePage,
  type FittedPage,
} from '../src/features/mushaf/mushaf-resources'
import type {
  MushafSource,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { StudyButton } from './study-button'

export type StudyWord = { readonly ref: WordReference; readonly text: string }

type PageLoad =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly page: FittedPage }

function moveBetweenWords(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

  event.preventDefault()
  const words = Array.from(
    event.currentTarget
      .closest('.study-arabic-lines')
      ?.querySelectorAll<HTMLButtonElement>('[data-study-word]') ?? [],
  )
  const index = words.indexOf(event.currentTarget)
  words[index + (event.key === 'ArrowLeft' ? 1 : -1)]?.focus()
}

export function StudySheet({
  number,
  source,
  highlightedWord,
  onSelectWord,
  onRetry,
}: {
  readonly number: number
  readonly source: MushafSource
  readonly highlightedWord?: WordReference
  readonly onSelectWord?: (word: StudyWord, trigger: HTMLButtonElement) => void
  readonly onRetry: () => void
}) {
  const [load, setLoad] = useState<PageLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [focusedWord, setFocusedWord] = useState<WordReference>()
  const layoutSample = source.edition === 'foundation-1441h'

  useEffect(() => {
    const read = acquirePage(number, source, attempt > 0)
    let current = true

    void read.ready
      .then((page) => {
        if (current && page) setLoad({ status: 'ready', page })
      })
      .catch(() => {
        if (current) setLoad({ status: 'failed' })
      })

    return () => {
      current = false
      read.release()
    }
  }, [number, source, attempt])

  if (load.status === 'loading') {
    return (
      <div
        className="relative @container aspect-100/183 wrap-normal grid gap-3 content-center justify-items-center px-3 text-center"
        role="status"
      >
        Loading Mushaf page {number}…
      </div>
    )
  }

  if (load.status === 'failed') {
    return (
      <div className="relative @container aspect-100/183 wrap-normal grid gap-3 content-center justify-items-center px-3 text-center">
        <p role="alert">Could not open Mushaf page {number}.</p>
        <StudyButton
          icon="retry"
          variant="ghost"
          onClick={() => {
            onRetry()
            setLoad({ status: 'loading' })
            setAttempt(attempt + 1)
          }}
        >
          Retry page
        </StudyButton>
      </div>
    )
  }

  const { lines, fontSize, font } = load.page
  const firstWord = lines
    .flatMap((line) => (line.type === 'ayah' ? line.tokens : []))
    .find(({ ref }) => ref)?.ref
  const activeWord = focusedWord ?? firstWord

  return (
    <div
      className="relative @container aspect-100/183 wrap-normal group/sheet"
      data-layout={layoutSample ? 'foundation-sample' : 'qul'}
    >
      <section
        className="study-arabic-lines py-[7cqi] px-(--study-line-padding)"
        aria-label={`Mushaf page ${number}`}
        dir="rtl"
        lang="ar"
        translate="no"
        style={
          {
            '--study-page-font': `"${font.family}"`,
            '--study-glyph-size': `${fontSize}cqi`,
            '--study-line-padding': `${linePaddingCqi}cqi`,
            '--study-word-gap': `${wordGapCqi}cqi`,
          } as CSSProperties
        }
      >
        {lines.map((line) => {
          if (line.type !== 'ayah') {
            return (
              <div
                className="flex h-[11.2cqi] items-baseline gap-(--study-word-gap) group-data-[layout=foundation-sample]/sheet:h-[10.8cqi] justify-center font-['Geeza_Pro',serif] text-[5cqi]"
                key={line.number}
              >
                {line.type === 'surah_name'
                  ? line.text
                  : 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'}
              </div>
            )
          }

          return (
            <div
              className="flex h-[11.2cqi] items-baseline gap-(--study-word-gap) group-data-[layout=foundation-sample]/sheet:h-[10.8cqi] justify-between data-[centered=true]:justify-center"
              data-centered={line.centered}
              key={line.number}
            >
              {line.tokens.map(({ ref, text, glyph }, index) => {
                const key = ref ?? `end-${index}`
                const print = (
                  <span
                    className="[unicode-bidi:isolate-override]"
                    aria-hidden="true"
                  >
                    {glyph}
                  </span>
                )

                if (onSelectWord && ref) {
                  return (
                    <button
                      key={key}
                      type="button"
                      className="flex-none whitespace-nowrap font-(family-name:--study-page-font) text-(length:--study-glyph-size) leading-[1.35] text-inherit [text-rendering:geometricPrecision] cursor-pointer border-0 bg-transparent p-0 hover:bg-study-canvas"
                      data-study-word={ref}
                      aria-label={text}
                      tabIndex={ref === activeWord ? 0 : -1}
                      onFocus={() => setFocusedWord(ref)}
                      onKeyDown={moveBetweenWords}
                      onClick={(event) =>
                        onSelectWord({ ref, text }, event.currentTarget)
                      }
                    >
                      {print}
                    </button>
                  )
                }

                return (
                  <span
                    key={key}
                    className="flex-none whitespace-nowrap font-(family-name:--study-page-font) text-(length:--study-glyph-size) leading-[1.35] text-inherit [text-rendering:geometricPrecision] data-[marked=true]:bg-study-accent data-[marked=true]:text-study-inverse"
                    data-marked={Boolean(ref && ref === highlightedWord)}
                  >
                    <span className="sr-only">{text}</span>
                    {print}
                  </span>
                )
              })}
            </div>
          )
        })}
      </section>
      <span
        className="absolute start-[5%] bottom-[1.5cqi] text-[min(0.875rem,4cqi)] tabular-nums"
        aria-hidden="true"
      >
        {number}
      </span>
    </div>
  )
}
