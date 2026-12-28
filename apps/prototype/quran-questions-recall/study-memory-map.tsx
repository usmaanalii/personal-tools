import { Button, Input } from '@scratch-pages/ui'
import { canRestoreFormFocus } from '../src/components/form-focus'
import { useState, useRef, type FormEvent } from 'react'
import { z } from 'zod'
import {
  confirmPassages,
  describeStudyLocation,
  formatPassage,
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

  const saved = useRef(false)
  const [error, setError] = useState<'range' | 'storage' | 'catalogue'>()
  const [hidden, setHidden] = useState(false)
  const range = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!sections) return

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
      saved.current = restoreFocus
      setSections(updated)
    } catch {
      setError('storage')
    }
  }

  const toggleLabel = hidden ? 'Reveal themes' : 'Hide themes'
  const rangeDescription = error === 'range' ? 'map-error' : undefined

  return (
    <details className="min-w-0 wrap-anywhere">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-ui-primary">
        Memorisation map
      </summary>

      {sections === null ? (
        <p role="alert">Could not read this map in this browser.</p>
      ) : (
        <>
          <p className="text-sm">
            Sections link to this question and stay in this browser for your
            account.
          </p>

          {sections.length > 0 && (
            <Button variant="outline" onClick={() => setHidden(!hidden)}>
              {toggleLabel}
            </Button>
          )}

          <ol aria-label="Map sections" dir="rtl" className="list-decimal ps-6">
            {sections.map(({ id, passage, theme, cue }) => (
              <li key={id} className="wrap-anywhere py-2">
                <Button
                  variant="outline"
                  dir="ltr"
                  className="max-w-full whitespace-normal"
                  onClick={() => onOpen(passage)}
                >
                  {formatPassage(passage)}

                  {passage.location &&
                    ` · ${describeStudyLocation(passage.location)}`}
                </Button>{' '}
                {!hidden && <strong dir="auto">{theme}</strong>}{' '}
                <bdi>{cue}</bdi>
              </li>
            ))}
          </ol>

          <form
            key={sections.length}
            onSubmit={saveSection}
            className="grid min-w-0 gap-3 py-3"
          >
            <label htmlFor="map-theme" className="grid min-w-0 gap-1">
              Theme
              <Input
                id="map-theme"
                readOnly={saving}
                ref={(input) => {
                  if (!input || !saved.current) return

                  saved.current = false
                  input.focus()
                }}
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
        </>
      )}
    </details>
  )
}
