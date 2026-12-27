import { Button } from '@scratch-pages/ui'
import { useEffect, useState } from 'react'
import { getWordGrammar } from '../src/features/quran/quran-api'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { ReaderAlert } from './reader-alert'

type Grammar = Awaited<ReturnType<typeof getWordGrammar>>
type Word = Pick<MushafWordActivation, 'ref' | 'text'>

function loadWordGrammar({ ref, text }: Word, signal: AbortSignal) {
  const [chapter, verse, position] = ref.split(':').map(Number)

  return getWordGrammar(
    { chapter: chapter ?? 0, verse: verse ?? 0, position: position ?? 0 },
    signal,
    text,
  )
}

export function WordFacts({
  word,
  loadGrammar = loadWordGrammar,
}: {
  readonly word: Word
  readonly loadGrammar: typeof loadWordGrammar | undefined
}) {
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<{
    attempt: number
    grammar: Grammar
  }>()
  const { ref, text } = word
  const grammar = response?.attempt === attempt ? response.grammar : undefined

  useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    const { signal } = controller
    void loadGrammar({ ref, text }, signal).then(
      (result) => {
        if (!signal.aborted) setResponse({ attempt, grammar: result })
      },
      () => {
        if (!signal.aborted) {
          setResponse({
            attempt,
            grammar: { status: 'temporarily_unavailable' },
          })
        }
      },
    )

    return () => controller.abort()
  }, [attempt, loadGrammar, open, ref, text])

  const root =
    grammar?.status === 'available' &&
    grammar.segments.find((segment) => segment.kind === 'stem' && segment.root)
      ?.root

  return (
    <details
      className="text-sm text-ui-muted"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold text-ui-foreground">
        Word details
      </summary>

      <dl className="mt-2 grid gap-2 divide-y divide-ui-border border-y border-ui-border">
        <div className="py-2">
          <dt className="font-semibold text-ui-foreground">Meaning source</dt>

          <dd className="m-0">
            <a
              className="text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
              href="https://qul.tarteel.ai/resources/translation/english-word-by-word-translation?tab=licence"
            >
              English Word by Word Translation, via QUL
            </a>
          </dd>
        </div>

        {open && (
          <div className="py-2">
            <dt className="font-semibold text-ui-foreground">Root</dt>

            <dd className="m-0">
              {!grammar && <span role="status">Loading root…</span>}

              {grammar?.status === 'temporarily_unavailable' && (
                <>
                  <ReaderAlert>The root could not be loaded.</ReaderAlert>

                  <Button
                    icon="retry"
                    variant="ghost"
                    size="compact"
                    onClick={() => setAttempt((previous) => previous + 1)}
                  >
                    Retry grammar
                  </Button>
                </>
              )}

              {root && (
                <bdi lang="ar" dir="rtl" className="text-lg">
                  {root}
                </bdi>
              )}

              {grammar &&
                grammar.status !== 'temporarily_unavailable' &&
                !root &&
                'No verified root for this word.'}
            </dd>
          </div>
        )}
      </dl>
    </details>
  )
}
