import { createElement, useCallback, useRef, useState } from 'react'
import type {
  MushafToken,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { getTouchedWord, getWordTargets } from './word-targets'

export function revealWord(element: HTMLButtonElement | null) {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export function AdaptivePassage({
  text,
  tokens,
  selection,
  onSelect,
}: {
  readonly text: string
  readonly tokens: readonly MushafToken[]
  readonly selection: WordReference | undefined
  readonly onSelect: (ref: WordReference) => void
}) {
  const [targets, setTargets] = useState<ReturnType<typeof getWordTargets>>([])
  const [failed, setFailed] = useState(false)
  const touched = useRef<ReturnType<typeof getTouchedWord>>(undefined)
  const draw = useCallback(
    (element: HTMLElementTagNameMap['dk-text'] | null) => {
      if (!element) return

      const layout = () => {
        try {
          setTargets(getWordTargets(element, tokens))
        } catch {
          setFailed(true)
        }
      }

      element.addEventListener('dk-layout', layout)
      void element.drawText().catch(() => setFailed(true))

      return () => element.removeEventListener('dk-layout', layout)
    },
    [tokens],
  )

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
      {createElement(
        'dk-text',
        {
          block: '',
          ref: draw,
          'aria-hidden': targets.length ? 'true' : undefined,
        },
        text,
      )}

      {targets.map(({ key, ref, text, style }) => {
        if (!ref)
          return (
            <span key={key} className="sr-only">
              {text}
            </span>
          )

        return (
          <button
            key={key}
            ref={
              selection === ref ? (element) => revealWord(element) : undefined
            }
            type="button"
            aria-label={text}
            aria-pressed={selection === ref}
            onClick={(event) => {
              const selected = event.detail ? (touched.current ?? ref) : ref
              touched.current = undefined
              onSelect(selected)
            }}
            style={style}
            className="absolute box-border cursor-pointer rounded-lg border-0 bg-transparent bg-clip-content p-0 before:absolute before:inset-0 hover:bg-ui-primary/10 focus-visible:outline-2 focus-visible:outline-ui-focus aria-pressed:bg-ui-primary/20"
          />
        )
      })}
    </div>
  )
}
