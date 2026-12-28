import { createElement, useCallback, useState } from 'react'
import type {
  MushafToken,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { getWordTargets } from './word-targets'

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
    <div className="relative">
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
            onClick={() => onSelect(ref)}
            style={style}
            className="absolute box-border cursor-pointer rounded-lg border-0 bg-transparent bg-clip-content p-0 hover:bg-ui-primary/10 focus-visible:outline-2 focus-visible:outline-ui-focus aria-pressed:bg-ui-primary/20"
          />
        )
      })}
    </div>
  )
}
