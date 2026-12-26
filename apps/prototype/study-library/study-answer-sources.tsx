import { Button } from '@scratch-pages/ui'
import { useState } from 'react'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

type AnswerSupport = NonNullable<StudyQuestion['answer_support']>

export function StudyQafEvidence({
  works,
}: {
  readonly works: readonly string[]
}) {
  return works.length ? (
    <section aria-label="Qaf evidence">
      <h3 className="font-semibold">Reported Qaf works</h3>

      <ul aria-label="Reported Qaf works">
        {[...new Set(works)].map((work) => (
          <li key={work}>
            <bdi>{work}</bdi>
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <p>No Qaf works reported</p>
  )
}

export function StudyAnswerSources({
  support,
  onUpdate,
}: {
  readonly support: StudyQuestion['answer_support']
  readonly onUpdate?: (support: AnswerSupport) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function toggleSource(id: string) {
    if (!support || saving || !onUpdate) return

    setSaving(true)
    setFailed(false)

    try {
      await onUpdate({
        ...support,
        sources: support.sources.map((source) =>
          source.id === id ? { ...source, checked: !source.checked } : source,
        ),
      })
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Sources">
      <h3 className="font-semibold">Sources</h3>

      {support?.sources.length ? (
        <ul className="grid gap-3">
          {support.sources.map((source) => {
            const label = `study-source-${source.id}`

            return (
              <li key={source.id}>
                {source.kind === 'book' ? (
                  <p id={label} className="wrap-anywhere" dir="auto">
                    {source.book} · {source.author} · {source.locator}
                  </p>
                ) : (
                  <a
                    id={label}
                    className="inline-block min-h-11 wrap-anywhere py-2 text-ui-primary underline"
                    href={source.url}
                  >
                    {source.url}
                  </a>
                )}

                <p>
                  {source.checked
                    ? 'Checked by you'
                    : 'Supplied citation · Unchecked'}
                </p>

                {onUpdate && (
                  <Button
                    variant="outline"
                    aria-pressed={Boolean(source.checked)}
                    aria-describedby={label}
                    disabled={saving}
                    onClick={() => void toggleSource(source.id)}
                  >
                    I checked this source
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p>No sources attached</p>
      )}

      {failed && <p role="alert">Could not update source checks. Try again.</p>}
    </section>
  )
}
