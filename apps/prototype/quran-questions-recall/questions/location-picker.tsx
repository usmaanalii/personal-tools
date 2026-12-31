import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import {
  getAayahReference,
  getPassagePages,
} from '@prototype/src/features/study/study-mushaf-location'
import {
  type CapturedStudyPassage,
  formatPassage,
  parseStudyPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import { EditorExcerpt, type ExcerptWords } from './editor-excerpt'
import { editorClass, fieldClass } from './editor-section'
import {
  loadSuggestions,
  suggestionLimit,
  focusSuggestion,
} from '../study-similar-passages'
import { readableArabic } from '@prototype/src/features/mushaf/mushaf-source'

export type EditorLocation = {
  readonly passage: CapturedStudyPassage
  readonly words: ExcerptWords
}

type Edition = CapturedStudyPassage['location']['edition']

export async function loadAayah(
  passage: StudyPassage,
  edition: Edition,
  signal: AbortSignal,
) {
  const source = createEditionSource(edition)
  const pages = passage.location?.occurrence
    ? [passage.location.page]
    : await getPassagePages(source, passage, signal)
  const reference = formatPassage(passage)
  const parts = await Promise.all(
    pages.map(async (page) => {
      const tokens = await source.loadWords(page, { signal })

      return tokens.flatMap(({ ref, text }) =>
        ref && getAayahReference(ref) === reference
          ? [{ ref, text, page }]
          : [],
      )
    }),
  )
  const words = parts.flat()

  if (!words.length) throw new Error('Missing aayah')

  return words
}

export function LocationPicker({
  edition,
  onCancel,
  onLink,
  onPage,
}: {
  readonly edition: Edition
  readonly onCancel: () => void
  readonly onLink: (location: EditorLocation) => void
  readonly onPage?: (() => void) | undefined
}) {
  const input = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<{
    readonly passage: StudyPassage
    readonly words: Awaited<ReturnType<typeof loadAayah>>
  }>()
  const [matches, setMatches] = useState<
    Awaited<ReturnType<typeof loadSuggestions>>
  >([])
  const [wordMode, setWordMode] = useState(false)
  const [visible, setVisible] = useState(suggestionLimit)
  const [position, setPosition] = useState('')
  const selected = result?.words.find(({ ref }) => ref === position)
  const target = wordMode ? selected : result?.words[0]
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController>(null)

  useEffect(() => {
    input.current?.focus()

    return () => request.current?.abort()
  }, [])

  function clearResult() {
    request.current?.abort()
    setLoading(false)
    setVisible(suggestionLimit)
    setMatches([])
    setWordMode(false)
    setPosition('')
    setResult(undefined)
    setError(undefined)
  }

  function showError(message: string) {
    setError(message)
    const form = input.current?.form

    if (
      document.activeElement === document.body ||
      form?.contains(document.activeElement)
    )
      input.current?.focus()
  }

  async function findMatches(query: string, signal: AbortSignal) {
    const suggestions = await loadSuggestions(query)

    if (signal.aborted) return

    setMatches(suggestions)

    if (!suggestions.length) showError('No matching aayah. Try another phrase.')
  }

  async function search(choice?: StudyPassage) {
    clearResult()
    const query = input.current?.value.trim() ?? ''
    const passage = choice ?? parseStudyPassage(query)
    const controller = new AbortController()
    request.current = controller
    setLoading(true)

    try {
      if (!passage && readableArabic.test(query)) {
        await findMatches(query, controller.signal)
        return
      }

      if (!passage || passage.start !== passage.end) {
        showError('Enter one aayah, such as 20:119, or an Arabic phrase.')
        return
      }

      const words = await loadAayah(passage, edition, controller.signal)

      if (!controller.signal.aborted) setResult({ passage, words })
    } catch {
      if (!controller.signal.aborted)
        showError(
          'Could not load this aayah. Check the reference and try again.',
        )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function confirm() {
    if (!result || !target) return

    const location = {
      edition,
      page: target.page,
      ...(wordMode && { occurrence: Number(target.ref.split(':')[2]) }),
    }
    onLink({ passage: { ...result.passage, location }, words: result.words })
  }

  return (
    <form
      aria-label="Add location"
      className={editorClass}
      onSubmit={(event) => {
        event.preventDefault()
        void search()
      }}
    >
      <header className="flex items-center gap-2 text-ui-primary">
        <IconButton
          icon="back"
          label="Cancel location selection"
          onClick={onCancel}
        />

        <h2 className="m-0 font-ui-heading text-xl">Add location</h2>
      </header>

      <label htmlFor="location-query">Aayah or Arabic phrase</label>

      <div className="flex gap-2">
        <Input
          id="location-query"
          type="search"
          ref={input}
          dir="auto"
          placeholder="20:119"
          className={fieldClass}
          onChange={clearResult}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'location-error' : undefined}
        />

        <IconButton type="submit" icon="search" label="Find aayah" />
      </div>

      {loading && <p role="status">Finding passage…</p>}

      {error && (
        <p id="location-error" role="alert">
          {error}
        </p>
      )}

      {matches.length > 0 && (
        <p role="status">Choose an aayah from {matches.length} matches.</p>
      )}

      {matches.slice(0, visible).map(({ passage, arabic }, index) => (
        <Button
          key={formatPassage(passage)}
          ref={
            visible > suggestionLimit && index === visible - suggestionLimit
              ? focusSuggestion
              : undefined
          }
          variant="ghost"
          className="grid! justify-items-end border-b! border-ui-border! text-right"
          aria-label={`Choose ${formatPassage(passage)}`}
          onClick={() => void search(passage)}
        >
          <bdi>{formatPassage(passage)}</bdi>

          <span lang="ar" dir="rtl" className="text-xl leading-loose">
            {arabic}
          </span>
        </Button>
      ))}

      {matches.length > visible && (
        <Button
          variant="ghost"
          onClick={() => setVisible(visible + suggestionLimit)}
        >
          Show more passages
        </Button>
      )}

      {result && (
        <>
          <EditorExcerpt
            reference={formatPassage(result.passage)}
            words={result.words}
            selected={target?.ref && wordMode ? target.ref : null}
          />

          <fieldset className="grid min-w-0 border-0 border-t border-ui-border px-0">
            <legend className="sr-only">Link to</legend>

            <label className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="scope"
                checked={!wordMode}
                onChange={() => setWordMode(false)}
              />
              Aayah
            </label>

            <label className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="scope"
                checked={wordMode}
                onChange={() => setWordMode(true)}
              />
              Word
            </label>

            {wordMode && (
              <select
                aria-label="Word position"
                value={position}
                onChange={(e) => setPosition(e.currentTarget.value)}
                className="min-h-11 rounded-ui-control border border-ui-border bg-ui-background text-lg"
              >
                <option value="">Choose a word</option>

                {result.words.map(({ ref, text }) => (
                  <option key={ref} value={ref}>
                    {ref.split(':')[2]} · {text}
                  </option>
                ))}
              </select>
            )}
          </fieldset>

          <Button
            variant="ghost"
            className="justify-self-start text-ui-primary!"
            disabled={!target}
            onClick={confirm}
          >
            {wordMode ? 'Link this word' : 'Link this aayah'}
          </Button>
        </>
      )}

      {onPage && (
        <Button variant="ghost" className="justify-self-start" onClick={onPage}>
          Choose on page
        </Button>
      )}
    </form>
  )
}
