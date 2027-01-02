import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from 'react'
import '@digitalkhatt/text-component'
import { flushSync } from 'react-dom'
import type { useWordDescriptions } from './use-word-descriptions'
import type { MushafPageProps } from './mushaf-page'
import { pageTimeoutMs } from './mushaf-resources'
import { MushafSkeleton } from './mushaf-skeleton'
import type { useAdaptiveReadiness } from './use-adaptive-readiness'
import type { getReadingBlocks } from './reading-blocks'
import type { MushafToken, WordReference } from './mushaf-source'
import { getTouchedWord, getWordTargets } from './word-targets'

export function revealWord(element: HTMLButtonElement | null) {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function centerPassage(element: HTMLSpanElement | null) {
  element?.scrollIntoView({ block: 'center' })
}

type Interaction = Pick<
  MushafPageProps,
  | 'onWordActivate'
  | 'concealedWords'
  | 'recall'
  | 'renderAdaptiveWord'
  | 'onWordElement'
  | 'highlightedWords'
  | 'knownWords'
  | 'showKnownHighlights'
> & {
  readonly getWordProps?: ReturnType<typeof useWordDescriptions>['getWordProps']
  readonly onUnavailable?: (failed: boolean) => void
  readonly tabStop?: WordReference | undefined
  readonly renderMarker?: (
    key: string,
    previous: WordReference | null | undefined,
    text: string,
    style: CSSProperties,
  ) => ReactNode
  readonly onWordFocus?: ((ref: WordReference) => void) | undefined
}

export default function AdaptiveText({
  adaptiveReady,
  onAdaptiveReady,
  blocks,
  number,
  zoom,
  ...interaction
}: Interaction &
  ReturnType<typeof useAdaptiveReadiness> & {
    readonly blocks: ReturnType<typeof getReadingBlocks>
    readonly number: number
    readonly zoom: number
  }) {
  const [loading, setLoading] = useState(() =>
    blocks.some(({ type }) => type === 'ayah'),
  )
  const reveal = useCallback(
    (rendered: boolean) => {
      setLoading(false)

      if (rendered) onAdaptiveReady()
    },
    [onAdaptiveReady],
  )

  return (
    <div className="relative">
      {loading && (
        <AdaptiveLoading number={number} statusOnly={adaptiveReady} />
      )}

      <div
        lang="ar"
        dir="rtl"
        className={`space-y-3 px-2 py-3 leading-loose ${loading ? 'invisible absolute inset-x-0 top-0' : ''}`}
        style={{ fontSize: `${zoom * 0.015}rem` }}
      >
        {blocks.map(({ type, text, tokens }, index) => {
          if (type === 'ayah')
            return (
              <AdaptivePassage
                key={tokens[0]?.ref ?? text}
                onSettled={reveal}
                text={text}
                tokens={tokens}
                {...interaction}
              />
            )

          if (interaction.recall && !interaction.recall.showSurahOpenings)
            return null

          const key =
            type === 'basmallah' ? `opening-${blocks[index - 1]?.text}` : text

          return (
            <div className="text-center" key={key}>
              {text}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PassageHighlight({
  targets,
  tokens,
  words,
}: {
  readonly targets: ReturnType<typeof getWordTargets>
  readonly tokens: readonly MushafToken[]
  readonly words: readonly WordReference[]
}) {
  const selected = targets.filter(({ ref, tokenIndex }) => {
    const word = ref ?? tokens[tokenIndex - 1]?.ref

    return word && words.includes(word)
  })

  const starts = selected.filter(
    ({ canvas }, index) => canvas !== selected[index - 1]?.canvas,
  )
  const end = selected.at(-1)?.style

  if (!end) return null

  return starts.map(({ key, style }, index) => {
    const { top, height } = style
    const right = index === 0 ? Math.max(0, style.right) : 0
    const next = starts[index + 1]?.style

    return (
      <span
        key={key}
        aria-hidden="true"
        data-passage-line=""
        className="pointer-events-none absolute -z-1"
        style={{
          top,
          right,
          left: next ? 0 : undefined,
          width: next ? undefined : end.right + end.width - right,
          height: next ? next.top - top : height,
        }}
      />
    )
  })
}

function AdaptiveLoading({
  number,
  statusOnly,
}: {
  readonly number: number
  readonly statusOnly: boolean
}) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), pageTimeoutMs)

    return () => window.clearTimeout(timer)
  }, [])

  if (!slow)
    return (
      <MushafSkeleton
        number={number}
        statusOnly={statusOnly}
        label="Loading adaptive text…"
      />
    )

  return (
    <span
      className="block py-3 text-center text-base"
      role="status"
      lang="en"
      dir="ltr"
    >
      Still loading adaptive text. You can switch to Strict Mushaf.
    </span>
  )
}

function AdaptivePassage({
  recall,
  concealedWords,
  onSettled,
  renderAdaptiveWord,
  text,
  tokens,
  highlightedWords,
  knownWords,
  getWordProps,
  onUnavailable,
  showKnownHighlights,
  tabStop,
  renderMarker,
  onWordFocus,
  onWordActivate,
  onWordElement,
}: Interaction & {
  readonly onSettled: (rendered: boolean) => void
  readonly text: string
  readonly tokens: readonly MushafToken[]
}) {
  const [targets, setTargets] = useState<ReturnType<typeof getWordTargets>>([])
  const [failed, setFailed] = useState(false)
  const firstHighlight = onWordActivate
    ? -1
    : targets.findIndex(({ ref }) => ref && highlightedWords?.includes(ref))
  function hidden(index: number) {
    const ref = tokens[index]?.ref

    if (!recall) return ref && concealedWords?.includes(ref)

    const word = ref ?? tokens[index - 1]?.ref

    return !word || !recall.visible.has(word)
  }

  const mask =
    recall || concealedWords?.length
      ? tokens
          .map(({ text }, index) => {
            const bit = hidden(index) ? '1' : '0'

            return bit.repeat(text.trim().split(/\s+/u).length)
          })
          .join('')
      : undefined
  const touched = useRef<ReturnType<typeof getTouchedWord>>(undefined)
  const draw = useCallback(
    (element: HTMLElementTagNameMap['dk-text'] | null) => {
      if (!element) return

      const layout = () => {
        try {
          const next = getWordTargets(element, tokens)

          flushSync(() => {
            setTargets(next)
            onSettled(true)
          })
        } catch {
          setFailed(true)
        }
      }

      element.addEventListener('dk-layout', layout)
      void element.drawText().catch(() => setFailed(true))

      return () => element.removeEventListener('dk-layout', layout)
    },
    [tokens, onSettled],
  )

  useEffect(() => {
    if (!failed) return

    onSettled(false)
    onUnavailable?.(true)
  }, [failed, onSettled, onUnavailable])

  if (failed)
    return (
      <p dir="ltr" lang="en" role="alert">
        Adaptive text is unavailable. Choose Strict Mushaf to read this page.
      </p>
    )

  return (
    <div
      className="relative"
      onPointerDown={(event) => {
        touched.current = undefined

        if (event.pointerType !== 'touch' || !event.isPrimary) return

        // A browser can snap the eventual click to a neighbouring button.
        touched.current = getTouchedWord(
          targets,
          event.currentTarget.getBoundingClientRect(),
          event.clientX,
          event.clientY,
        )
      }}
      onPointerCancel={() => {
        touched.current = undefined
      }}
    >
      {renderAdaptiveWord && !!highlightedWords?.length && (
        <PassageHighlight
          targets={targets}
          tokens={tokens}
          words={highlightedWords}
        />
      )}

      {createElement(
        'dk-text',
        {
          block: '',
          ref: draw,
          'data-conceal': mask?.includes('1') ? mask : undefined,
          'aria-hidden': 'true',
        },
        <span className="invisible">{text}</span>,
      )}

      {targets.map(({ key, ref, text, style, tokenIndex }, index) => {
        if (recall && hidden(tokenIndex)) return null

        if (!ref && renderMarker)
          return renderMarker(
            key,
            tokens[tokenIndex - 1]?.ref,
            text.slice(1),
            style,
          )

        if (!ref)
          return (
            <span key={key} className="sr-only">
              {text}
            </span>
          )

        if (concealedWords?.includes(ref))
          return (
            <span
              key={key}
              ref={index === firstHighlight ? centerPassage : undefined}
              className="absolute box-border flex items-center"
              style={style}
            >
              <span
                data-active-mask={highlightedWords?.includes(ref)}
                className="h-2/3 w-full rounded-sm bg-ui-border data-[active-mask=true]:ring-2 data-[active-mask=true]:ring-inset data-[active-mask=true]:ring-ui-primary"
              />

              {targets[index - 1]?.tokenIndex !== tokenIndex && (
                <span className="sr-only" lang="en" dir="ltr">
                  Missing word
                </span>
              )}
            </span>
          )

        if (renderAdaptiveWord)
          return (
            <span key={key} className="absolute box-border" style={style}>
              {renderAdaptiveWord(ref, text)}
            </span>
          )

        if (!onWordActivate)
          return (
            <span
              key={key}
              ref={index === firstHighlight ? centerPassage : undefined}
              className="absolute box-border rounded-sm bg-clip-content data-[highlighted=true]:bg-ui-primary/20"
              data-highlighted={highlightedWords?.includes(ref)}
              style={style}
            >
              <span className="sr-only">{text}</span>
            </span>
          )

        return (
          <button
            key={key}
            ref={(element) => onWordElement?.(ref, element)}
            type="button"
            aria-label={text}
            {...getWordProps?.(ref)}
            data-known-highlight={knownWords?.has(ref) && showKnownHighlights}
            tabIndex={onWordFocus && ref !== tabStop ? -1 : onWordFocus && 0}
            onFocus={onWordFocus ? () => onWordFocus(ref) : undefined}
            aria-pressed={highlightedWords?.includes(ref) ?? false}
            onClick={(event) => {
              const selected = event.detail ? (touched.current ?? ref) : ref
              touched.current = undefined

              if (concealedWords?.includes(selected)) return

              const target = targets.find((item) => item.ref === selected)

              onWordActivate?.({
                ref: selected,
                text: target?.text ?? text,
                trigger: event.currentTarget,
                keyboard: event.detail === 0,
              })
            }}
            style={style}
            className="pointer-events-auto absolute box-border cursor-pointer rounded-lg border-0 bg-transparent bg-clip-content p-0 before:absolute before:inset-0 hover:bg-ui-primary/10 focus-visible:outline-2 focus-visible:outline-ui-focus aria-pressed:bg-ui-primary/20"
          >
            {knownWords?.has(ref) && showKnownHighlights && (
              <span
                aria-hidden="true"
                className="block h-full border-b-2 border-ui-primary"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
