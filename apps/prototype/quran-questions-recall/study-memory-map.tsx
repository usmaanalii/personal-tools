import { Button, Input } from '@scratch-pages/ui'
import { PassageLink } from './reference-button'
import { StudyTransitions } from './study-transitions'
import { chapters as chapterNames } from '../src/features/mushaf/surah-names'
import { canRestoreFormFocus } from '../src/components/form-focus'
import { useState, useRef, type FormEvent } from 'react'
import { z } from 'zod'
import {
  confirmPassages,
  passageSchema,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

const sectionsSchema = z.array(
  z.object({
    id: z.uuid(),
    passage: passageSchema,
    theme: z.string(),
    cue: z.string(),
  }),
)

function readSections(key: string) {
  return sectionsSchema.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
}

function getSectionPassage(question: StudyQuestion, passage: StudyPassage) {
  const { surah, aayah, page, edition } = question

  if (page && edition && surah === passage.surah && aayah === passage.start)
    return { ...passage, location: { page, edition } }

  const location = question.passages?.find(
    (item) =>
      item.location &&
      item.surah === passage.surah &&
      item.start === passage.start,
  )?.location

  return location
    ? {
        ...passage,
        location: { page: location.page, edition: location.edition },
      }
    : passage
}

export function StudyMemoryMap({
  accountId,
  question,
  onOpen,
}: {
  readonly onOpen: (passage: StudyPassage) => void
  readonly accountId: string
  readonly question: StudyQuestion
}) {
  const key = `study-map:${accountId}:${question.id}`
  const [sections, setSections] = useState(() => {
    try {
      return readSections(key)
    } catch {
      return null
    }
  })

  const focusAddSection = useRef(false)
  const [editor, setEditor] = useState<'section' | 'transition'>()
  const adding = editor === 'section'
  const [error, setError] = useState<'range' | 'storage' | 'catalogue'>()
  const [hidden, setHidden] = useState(false)
  const range = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!sections || saving) return

    const form = event.currentTarget
    const data = new FormData(form)

    setSaving(true)
    const passages = await confirmPassages(
      String(data.get('range')),
      new AbortController().signal,
    ).catch((reason: unknown) =>
      reason instanceof RangeError ? [] : undefined,
    )
    setSaving(false)

    if (!form.isConnected) return

    if (!passages) {
      setError('catalogue')
      return
    }

    const passage = passages[0]
    const restoreFocus = canRestoreFormFocus(form)
    const invalidRange = restoreFocus ? range.current : null

    if (!passage || passages.length !== 1) {
      setError('range')

      invalidRange?.focus()

      return
    }

    try {
      const updated = [
        ...readSections(key),
        {
          id: crypto.randomUUID(),
          passage: getSectionPassage(question, passage),
          theme: String(data.get('theme')),
          cue: String(data.get('cue')),
        },
      ]

      localStorage.setItem(key, JSON.stringify(updated))
      setError(undefined)
      focusAddSection.current = restoreFocus
      setSections(updated)
      setEditor(undefined)
    } catch {
      setError('storage')
    }
  }

  const toggleLabel = hidden ? 'Reveal themes' : 'Hide themes'
  const rangeDescription = error === 'range' ? 'map-error' : undefined
  const surahs = sections?.map(({ passage }) => chapterNames[passage.surah - 1])

  const summaryClass =
    'min-h-11 cursor-pointer py-2 font-serif text-lg font-semibold text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus'

  const map = (
    <details className="min-w-0 wrap-anywhere">
      <summary className={summaryClass}>Memorisation map</summary>

      {sections === null ? (
        <p role="alert">Could not read this map in this browser.</p>
      ) : (
        <>
          {sections.length > 0 && (
            <h3 className="mt-4 mb-3 font-ui-heading text-xl font-semibold text-ui-primary">
              {[...new Set(surahs)].join(' · ')}
            </h3>
          )}

          <ol
            aria-label="Map sections"
            dir="rtl"
            className="ml-2 list-none border-l border-ui-border pl-5"
          >
            {sections.map(({ id, passage, theme, cue }) => (
              <li
                key={id}
                dir="ltr"
                className="relative grid justify-items-start wrap-anywhere pb-3 before:absolute before:top-4 before:-left-5 before:size-2.5 before:-translate-x-1/2 before:rounded-full before:bg-ui-primary"
              >
                <PassageLink passage={passage} openPassage={onOpen} />{' '}
                {!hidden && (
                  <strong className="px-2 font-medium" dir="auto">
                    {theme}
                  </strong>
                )}{' '}
                {cue && <bdi className="px-2 text-sm text-ui-muted">{cue}</bdi>}
              </li>
            ))}
          </ol>

          {sections.length > 0 && !editor && (
            <Button
              size="compact"
              variant="ghost"
              className="text-ui-primary!"
              onClick={() => setHidden(!hidden)}
            >
              {toggleLabel}
            </Button>
          )}

          {editor !== 'transition' && (
            <Button
              ref={(button) => {
                if (!button || !focusAddSection.current) return

                focusAddSection.current = false
                button.focus()
              }}
              size="compact"
              className="text-ui-primary!"
              variant="ghost"
              icon={adding ? 'close' : 'add'}
              disabled={saving}
              aria-expanded={adding}
              onClick={() => {
                setEditor(adding ? undefined : 'section')
                setError(undefined)
              }}
            >
              {adding ? 'Cancel' : 'Add section'}
            </Button>
          )}

          {adding && (
            <form onSubmit={saveSection} className="grid min-w-0 gap-3 py-3">
              <label htmlFor="map-theme" className="grid min-w-0 gap-1">
                Theme
                <Input
                  id="map-theme"
                  readOnly={saving}
                  ref={focusTheme}
                  name="theme"
                  dir="auto"
                  required
                />
              </label>

              <label htmlFor="map-range" className="grid min-w-0 gap-1">
                Aayah range
                <Input
                  id="map-range"
                  readOnly={saving}
                  ref={range}
                  aria-invalid={error === 'range'}
                  aria-describedby={rangeDescription}
                  name="range"
                  placeholder="1:1–3"
                  required
                />
              </label>

              {error === 'range' && (
                <p id="map-error" role="alert">
                  Enter one valid aayah or range, such as 1:1–3.
                </p>
              )}

              {error === 'catalogue' && (
                <p role="alert">Could not check the Surah. Try again.</p>
              )}

              {error === 'storage' && (
                <p role="alert">
                  Could not save. Check browser storage and try again.
                </p>
              )}

              <label htmlFor="map-cue" className="grid min-w-0 gap-1">
                Cue (optional)
                <Input id="map-cue" name="cue" dir="auto" readOnly={saving} />
              </label>

              <Button disabled={saving} type="submit">
                Save section
              </Button>
            </form>
          )}
        </>
      )}
    </details>
  )

  return (
    <>
      {map}

      {question.answer?.trim() && !adding && (
        <details className="min-w-0 wrap-anywhere">
          <summary className={summaryClass}>Practise transitions</summary>

          <StudyTransitions
            accountId={accountId}
            questionId={question.id}
            adding={editor === 'transition'}
            onToggle={() => setEditor(editor ? undefined : 'transition')}
          />
        </details>
      )}
    </>
  )
}

function focusTheme(input: HTMLInputElement | null) {
  input?.focus()
}
