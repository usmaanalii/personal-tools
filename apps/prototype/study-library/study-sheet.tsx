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
      <div className="study-sheet-message" role="status">
        Loading Mushaf page {number}…
      </div>
    )
  }

  if (load.status === 'failed') {
    return (
      <div className="study-sheet-message">
        <p role="alert">Could not open Mushaf page {number}.</p>
        <StudyButton
          variant="outline"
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
      className="study-sheet"
      data-layout={layoutSample ? 'foundation-sample' : 'qul'}
    >
      <section
        className="study-arabic-lines"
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
                className="study-script-line study-script-heading"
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
              className="study-script-line"
              data-centered={line.centered}
              key={line.number}
            >
              {line.tokens.map(({ ref, text, glyph }, index) => {
                const key = ref ?? `end-${index}`
                const print = (
                  <span className="study-print" aria-hidden="true">
                    {glyph}
                  </span>
                )

                if (onSelectWord && ref) {
                  return (
                    <button
                      key={key}
                      type="button"
                      className="study-glyph study-word-button"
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
                    className="study-glyph"
                    data-marked={Boolean(ref && ref === highlightedWord)}
                  >
                    <span className="study-visually-hidden">{text}</span>
                    {print}
                  </span>
                )
              })}
            </div>
          )
        })}
      </section>
      <span className="study-folio" aria-hidden="true">
        {number}
      </span>
    </div>
  )
}
